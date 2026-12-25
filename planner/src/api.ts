import type { Env } from "./env";
import { verifyAccess } from "./access";
import { Notion, NotionError } from "./notion";
import { DS, HABITS, P, SIZE_LABEL, type HabitKey } from "./schema";
import { W } from "./props";
import { localDay } from "./dates";
import { buildSnapshot, toDayReview, toTask, withProgress, type Snapshot } from "./snapshot";
import { isStale, readSnapshot, tryLock, unlock, writeSnapshot } from "./cache";

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
const fail = (status: number, error: string) => json({ error }, status);

export const makeNotion = (env: Env) => new Notion({ token: env.NOTION_TOKEN });

export async function refresh(env: Env, notion = makeNotion(env)): Promise<Snapshot> {
  const s = await buildSnapshot(notion);
  await writeSnapshot(env, s);
  return s;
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

async function patchTask(env: Env, ctx: ExecutionContext, id: string, body: Record<string, unknown>) {
  const snap = await getSnapshot(env, ctx);
  // 이 앱이 아는 할 일만 고쳐요. 노션의 다른 페이지는 이 중계로 못 건드려요.
  if (!snap.tasks.some((t) => t.id === id)) return fail(404, "이 할 일을 찾지 못했어요. 새로고침해 주세요.");
  const props: Record<string, unknown> = {};
  if (typeof body.done === "boolean") props[P.tasks.completedAt] = W.date(body.done ? localDay(new Date()) : null);
  if (typeof body.now === "boolean") props[P.tasks.now] = W.checkbox(body.now);
  if (isDay(body.deadline) || body.deadline === null) props[P.tasks.deadline] = W.date(body.deadline as string | null);
  if (Object.keys(props).length === 0) return fail(400, "바꿀 내용이 없어요.");
  const page = await makeNotion(env).updatePage(id, props);
  const task = toTask(page);
  const next = withProgress({ ...snap, tasks: snap.tasks.map((t) => (t.id === id ? task : t)) });
  await writeSnapshot(env, next);
  return json({ task });
}

async function createTask(env: Env, ctx: ExecutionContext, body: Record<string, unknown>) {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 200) return fail(400, "할 일 이름을 200자 안으로 적어 주세요.");
  const snap = await getSnapshot(env, ctx);
  const props: Record<string, unknown> = { [P.tasks.name]: W.title(name) };
  if (typeof body.folderId === "string") {
    if (!snap.folders.some((f) => f.id === body.folderId)) return fail(400, "폴더를 찾지 못했어요.");
    props[P.tasks.folder] = W.relation([body.folderId]);
  }
  if (isDay(body.deadline)) props[P.tasks.deadline] = W.date(body.deadline);
  if (body.now === true) props[P.tasks.now] = W.checkbox(true);
  if (typeof body.size === "string" && SIZE_LABEL[body.size]) props[P.tasks.size] = W.select(SIZE_LABEL[body.size]);
  const page = await makeNotion(env).createPage(DS.tasks, props);
  const task = toTask(page);
  await writeSnapshot(env, withProgress({ ...snap, tasks: [...snap.tasks, task] }));
  return json({ task }, 201);
}

async function patchTodayReview(env: Env, ctx: ExecutionContext, body: Record<string, unknown>) {
  const snap = await getSnapshot(env, ctx);
  const review = snap.today_review;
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
  const page = await makeNotion(env).updatePage(review.id, props);
  const today_review = toDayReview(page);
  await writeSnapshot(env, { ...snap, today_review });
  return json({ review: today_review });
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
      const body = await readBody(req);
      if (method === "POST" && path === "/api/refresh") return json(await refresh(env));
      if (!body) return fail(400, "요청 형식이 맞지 않아요.");
      const m = path.match(/^\/api\/tasks\/([0-9a-f-]{32,36})$/i);
      if (method === "PATCH" && m) return await patchTask(env, ctx, m[1], body);
      if (method === "POST" && path === "/api/tasks") return await createTask(env, ctx, body);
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
