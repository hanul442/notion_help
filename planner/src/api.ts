import type { Env } from "./env";
import { verifyAccess } from "./access";
import { Notion, NotionError } from "./notion";
import { CAPTURE_MEMO_TYPE, DS, HABITS, NOTION_SIZE, P, type HabitKey } from "./schema";
import { W } from "./props";
import { localDay } from "../shared/dates";
import { STATES, SIZE_ORDER, type Size, type Snapshot, type State, type Task } from "../shared/types";
import { appendHistory, statPoint } from "../shared/analytics";
import { scoreMap, seasonOf, seasonScores } from "../shared/tier";
import { buildSnapshot, toDayReview, toMemo, toTask, todayReview } from "./snapshot";
import { isStale, readHistory, readSnapshot, tryLock, unlock, writeHistory, writeSnapshot } from "./cache";
import { classify } from "./ai";

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
const fail = (status: number, error: string) => json({ error }, status);

export const makeNotion = (env: Env) => new Notion({ token: env.NOTION_TOKEN });

/** 노션을 새로 읽어 묶음을 만들고, 오늘 상태별 개수를 기록에 더해요 (하루 한 번만 KV에 써요). */
export async function refresh(env: Env, notion = makeNotion(env)): Promise<Snapshot> {
  let history = await readHistory(env);
  const s = await buildSnapshot(notion, history);
  const last = history[history.length - 1];
  if (!last || last.date !== s.today) {
    history = appendHistory(history, { ...statPoint(s.tasks, s.today), scores: scoreMap(seasonScores(s, seasonOf(s.today))) });
    await writeHistory(env, history);
  }
  const snap = { ...s, history };
  await writeSnapshot(env, snap);
  return snap;
}

async function getSnapshot(env: Env, ctx: ExecutionContext): Promise<Snapshot> {
  const cached = await readSnapshot(env);
  if (!cached) return refresh(env);
  if (isStale(cached) && (await tryLock(env))) {
    ctx.waitUntil(refresh(env).catch(() => undefined).finally(() => unlock(env)));
  }
  return cached;
}

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isState = (v: unknown): v is State => typeof v === "string" && (STATES as string[]).includes(v);
const isSize = (v: unknown): v is Size => typeof v === "string" && (SIZE_ORDER as string[]).includes(v);

async function readBody(req: Request): Promise<Record<string, unknown> | null> {
  if (!(req.headers.get("Content-Type") ?? "").includes("application/json")) return null;
  try {
    const b = await req.json();
    return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** 다른 사이트에서 몰래 보내는 쓰기 요청을 막아요. */
function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("Origin");
  return origin === null || origin === new URL(req.url).origin;
}

const withTasks = (s: Snapshot, tasks: Task[]) => ({ ...s, tasks });

/** 할 일 고치기: 상태·완료·지금 할 것·마감·크기·폴더 */
export function taskPatchProps(old: Task, body: Record<string, unknown>, snap: Snapshot, today: string): Record<string, unknown> | string {
  const props: Record<string, unknown> = {};
  let state: State | undefined;
  if (typeof body.done === "boolean") state = body.done ? "완료" : old.state === "완료" || old.completedAt ? "할 일" : old.state ?? "할 일";
  if (body.state !== undefined) {
    if (!isState(body.state)) return "상태 값이 맞지 않아요.";
    state = body.state;
  }
  if (state) {
    props[P.tasks.state] = W.select(state);
    // 완료일이 진행률·회고·티어의 기준이라 상태와 같이 맞춰요.
    if (state === "완료" && !old.completedAt) props[P.tasks.completedAt] = W.date(today);
    if (state !== "완료" && old.completedAt) props[P.tasks.completedAt] = W.date(null);
    if (state === "완료" || state === "취소") props[P.tasks.now] = W.checkbox(false);
  }
  if (typeof body.now === "boolean" && !(state === "완료" || state === "취소")) props[P.tasks.now] = W.checkbox(body.now);
  if (body.deadline !== undefined) {
    if (!(isDay(body.deadline) || body.deadline === null)) return "마감 날짜 형식이 맞지 않아요.";
    props[P.tasks.deadline] = W.date(body.deadline as string | null);
    // 처음 마감을 기억해 둬야 연기를 셀 수 있어요.
    if (!old.firstDeadline && (old.deadline || body.deadline)) props[P.tasks.firstDeadline] = W.date(old.deadline ?? (body.deadline as string));
  }
  if (body.size !== undefined) {
    if (!(isSize(body.size) || body.size === null)) return "크기 값이 맞지 않아요.";
    props[P.tasks.size] = W.select(body.size ? NOTION_SIZE[body.size as Size] : null);
  }
  if (body.folderId !== undefined) {
    if (body.folderId !== null && !snap.folders.some((f) => f.id === body.folderId)) return "폴더를 찾지 못했어요.";
    props[P.tasks.folder] = W.relation(body.folderId ? [body.folderId as string] : []);
  }
  return props;
}

async function patchTask(env: Env, ctx: ExecutionContext, id: string, body: Record<string, unknown>) {
  const snap = await getSnapshot(env, ctx);
  const old = snap.tasks.find((t) => t.id === id);
  // 이 앱이 아는 할 일만 고쳐요. 노션의 다른 페이지는 이 중계로 못 건드려요.
  if (!old) return fail(404, "이 할 일을 찾지 못했어요. 새로고침해 주세요.");
  const props = taskPatchProps(old, body, snap, localDay(new Date()));
  if (typeof props === "string") return fail(400, props);
  if (Object.keys(props).length === 0) return fail(400, "바꿀 내용이 없어요.");
  const task = toTask(await makeNotion(env).updatePage(id, props));
  await writeSnapshot(env, withTasks(snap, snap.tasks.map((t) => (t.id === id ? task : t))));
  return json({ task });
}

function newTaskProps(body: Record<string, unknown>, snap: Snapshot): Record<string, unknown> | string {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 200) return "할 일 이름을 200자 안으로 적어 주세요.";
  const props: Record<string, unknown> = { [P.tasks.name]: W.title(name) };
  props[P.tasks.state] = W.select(isState(body.state) ? body.state : "할 일");
  if (typeof body.folderId === "string") {
    if (!snap.folders.some((f) => f.id === body.folderId)) return "폴더를 찾지 못했어요.";
    props[P.tasks.folder] = W.relation([body.folderId]);
  }
  if (isDay(body.deadline)) {
    props[P.tasks.deadline] = W.date(body.deadline);
    props[P.tasks.firstDeadline] = W.date(body.deadline);
  }
  if (body.now === true) props[P.tasks.now] = W.checkbox(true);
  if (isSize(body.size)) props[P.tasks.size] = W.select(NOTION_SIZE[body.size]);
  return props;
}

async function createTask(env: Env, ctx: ExecutionContext, body: Record<string, unknown>) {
  const snap = await getSnapshot(env, ctx);
  const props = newTaskProps(body, snap);
  if (typeof props === "string") return fail(400, props);
  const task = toTask(await makeNotion(env).createPage(DS.tasks, props));
  await writeSnapshot(env, withTasks(snap, [...snap.tasks, task]));
  return json({ task }, 201);
}

async function classifyCapture(env: Env, ctx: ExecutionContext, body: Record<string, unknown>) {
  const text = typeof body.text === "string" ? body.text : "";
  if (!text.trim()) return fail(400, "붙여넣은 내용이 없어요.");
  if (text.length > 5000) return fail(400, "한 번에 5,000자까지 넣을 수 있어요.");
  const snap = await getSnapshot(env, ctx);
  return json(await classify(env, text, snap.folders));
}

async function commitCapture(env: Env, ctx: ExecutionContext, body: Record<string, unknown>) {
  const items = Array.isArray(body.items) ? body.items : null;
  if (!items || items.length === 0 || items.length > 50) return fail(400, "넣을 줄을 1~50개로 보내 주세요.");
  const snap = await getSnapshot(env, ctx);
  const folderOk = (id: unknown) => id === null || id === undefined || (typeof id === "string" && snap.folders.some((f) => f.id === id));
  for (const it of items as any[]) {
    if (!it || typeof it.text !== "string" || !it.text.trim() || it.text.length > 200) return fail(400, "줄마다 200자 안으로 적어 주세요.");
    if (it.kind !== "task" && it.kind !== "memo") return fail(400, "할 일인지 메모인지 정해 주세요.");
    if (!folderOk(it.folderId)) return fail(400, "폴더를 찾지 못했어요.");
  }
  const notion = makeNotion(env);
  const tasks: Task[] = [];
  const memos = [];
  const failedIdx: number[] = [];
  for (const [i, it] of (items as any[]).entries()) {
    try {
      if (it.kind === "task") {
        const props: Record<string, unknown> = { [P.tasks.name]: W.title(it.text.trim()), [P.tasks.state]: W.select("보관함") };
        if (it.folderId) props[P.tasks.folder] = W.relation([it.folderId]);
        tasks.push(toTask(await notion.createPage(DS.tasks, props)));
      } else {
        const props: Record<string, unknown> = { [P.memo.name]: W.title(it.text.trim()), [P.memo.type]: W.select(CAPTURE_MEMO_TYPE) };
        if (it.folderId) props[P.memo.folder] = W.relation([it.folderId]);
        memos.push(toMemo(await notion.createPage(DS.memo, props)));
      }
    } catch {
      failedIdx.push(i);
    }
  }
  await writeSnapshot(env, { ...snap, tasks: [...snap.tasks, ...tasks], memos: [...memos, ...snap.memos] });
  const failed = failedIdx.length;
  return json({ tasks, memos, failed, failedIdx }, failed && !tasks.length && !memos.length ? 502 : 201);
}

async function patchMemo(env: Env, ctx: ExecutionContext, id: string, body: Record<string, unknown>) {
  const snap = await getSnapshot(env, ctx);
  if (!snap.memos.some((m) => m.id === id)) return fail(404, "이 메모를 찾지 못했어요. 새로고침해 주세요.");
  if (body.done !== true) return fail(400, "바꿀 내용이 없어요.");
  await makeNotion(env).updatePage(id, { [P.memo.done]: W.checkbox(true) });
  await writeSnapshot(env, { ...snap, memos: snap.memos.filter((m) => m.id !== id) });
  return json({ ok: true });
}

async function patchTodayReview(env: Env, ctx: ExecutionContext, body: Record<string, unknown>) {
  const snap = await getSnapshot(env, ctx);
  const review = todayReview(snap);
  // 매일 회고 페이지는 notion_help 의 review-sync 가 매일 자정에 만들어요.
  if (!review || review.date !== localDay(new Date())) return fail(409, "오늘 회고 페이지가 아직 없어요. 잠시 뒤 새로고침해 주세요.");
  const props: Record<string, unknown> = {};
  for (const k of ["keep", "problem", "try"] as const) {
    const v = body[k];
    if (typeof v === "string") {
      if (v.length > 2000) return fail(400, "회고는 칸마다 2,000자 안으로 적어 주세요.");
      props[P.review[k]] = W.text(v);
    }
  }
  if (body.habits && typeof body.habits === "object") {
    for (const [k, v] of Object.entries(body.habits as Record<string, unknown>)) {
      if (k in HABITS && typeof v === "boolean") props[HABITS[k as HabitKey]] = W.checkbox(v);
    }
  }
  if (Object.keys(props).length === 0) return fail(400, "바꿀 내용이 없어요.");
  const updated = toDayReview(await makeNotion(env).updatePage(review.id, props));
  await writeSnapshot(env, { ...snap, days: snap.days.map((d) => (d.id === review.id ? updated : d)) });
  return json({ review: updated });
}

export async function handleApi(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const auth = await verifyAccess(req, env);
  if (!auth.ok) return fail(auth.reason === "not_configured" ? 503 : 403, "들어올 수 없어요.");

  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, "");
  const method = req.method.toUpperCase();
  const writing = method !== "GET" && method !== "HEAD";
  if (writing && !sameOrigin(req)) return fail(403, "들어올 수 없어요.");

  try {
    if (method === "GET" && path === "/api/health") return json({ ok: true, email: auth.email });
    if (method === "GET" && path === "/api/snapshot") {
      const s = await getSnapshot(env, ctx);
      return json(s, 200, { "X-Snapshot-Age": String(Math.round((Date.now() - Date.parse(s.builtAt)) / 1000)) });
    }
    if (writing) {
      if (method === "POST" && path === "/api/refresh") return json(await refresh(env));
      const body = await readBody(req);
      if (!body) return fail(400, "요청 형식이 맞지 않아요.");
      const task = path.match(/^\/api\/tasks\/([0-9a-f-]{32,36})$/i);
      if (method === "PATCH" && task) return await patchTask(env, ctx, task[1], body);
      if (method === "POST" && path === "/api/tasks") return await createTask(env, ctx, body);
      if (method === "POST" && path === "/api/capture/classify") return await classifyCapture(env, ctx, body);
      if (method === "POST" && path === "/api/capture/commit") return await commitCapture(env, ctx, body);
      const memo = path.match(/^\/api\/memos\/([0-9a-f-]{32,36})$/i);
      if (method === "PATCH" && memo) return await patchMemo(env, ctx, memo[1], body);
      if (method === "PATCH" && path === "/api/review/today") return await patchTodayReview(env, ctx, body);
    }
    return fail(404, "없는 주소예요.");
  } catch (e) {
    if (e instanceof NotionError) {
      const msg = e.status === 429 ? "노션이 잠깐 바빠요. 조금 뒤에 다시 해 주세요." : "노션에 저장하지 못했어요. 다시 시도해 주세요.";
      return fail(502, msg);
    }
    return fail(500, "잠깐 문제가 생겼어요. 다시 시도해 주세요.");
  }
}
