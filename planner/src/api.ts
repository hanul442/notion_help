import type { Env } from "./env";
import { verifyAccess } from "./access";
import { CAPTURE_MEMO_TYPE, HABIT_FOLDERS } from "./schema";
import { localDay } from "../shared/dates";
import { ENERGIES, HABIT_KEYS, HABIT_LABEL, STATES, SIZE_ORDER, type DayReview, type Folder, type Memo, type PeriodReview, type Size, type State, type Task } from "../shared/types";
import { dayStmt, ensureDay, folderStmt, getTask, toFocus, toTrash, insertTask, loadSnapshot, newId, periodStmt, taskStmt, toDay, toFolder, toMemo, toPeriod, toTask, updateRow } from "./db";
import { ASK_MODES, ask, classify, planContext, type AskMode } from "./ai";
import { ensureSchema } from "./sql";
import { trashPlan, type TrashKind } from "../shared/trash";

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
const fail = (status: number, error: string) => json({ error }, status);

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isState = (v: unknown): v is State => typeof v === "string" && (STATES as string[]).includes(v);
const isSize = (v: unknown): v is Size => typeof v === "string" && (SIZE_ORDER as string[]).includes(v);
const today = () => localDay(new Date());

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

const folderExists = async (db: D1Database, id: string) => !!(await db.prepare("SELECT 1 FROM folders WHERE id = ?").bind(id).first());
const areaExists = async (db: D1Database, id: string) => !!(await db.prepare("SELECT 1 FROM areas WHERE id = ?").bind(id).first());

/** 할 일 고치기: 상태·완료·지금 할 것·마감·크기·폴더 → 바꿀 칸 */
export async function taskPatchCols(db: D1Database, old: Task, body: Record<string, unknown>, day: string): Promise<Record<string, unknown> | string> {
  const cols: Record<string, unknown> = {};
  let state: State | undefined;
  if (typeof body.done === "boolean") state = body.done ? "완료" : old.state === "완료" || old.completedAt ? "할 일" : old.state ?? "할 일";
  if (body.state !== undefined) {
    if (!isState(body.state)) return "상태 값이 맞지 않아요.";
    state = body.state;
  }
  if (state) {
    cols.state = state;
    // 완료일이 진행률·회고·티어의 기준이라 상태와 같이 맞춰요.
    if (state === "완료" && !old.completedAt) cols.completed_at = day;
    if (state !== "완료" && old.completedAt) cols.completed_at = null;
    if (state === "완료" || state === "취소") cols.now = 0;
  }
  if (typeof body.now === "boolean" && !(state === "완료" || state === "취소")) cols.now = body.now ? 1 : 0;
  if (body.deadline !== undefined) {
    if (!(isDay(body.deadline) || body.deadline === null)) return "마감 날짜 형식이 맞지 않아요.";
    cols.deadline = body.deadline;
    // 처음 마감을 기억해 둬야 연기를 셀 수 있어요.
    if (!old.firstDeadline && (old.deadline || body.deadline)) cols.first_deadline = old.deadline ?? body.deadline;
  }
  if (body.size !== undefined) {
    if (!(isSize(body.size) || body.size === null)) return "크기 값이 맞지 않아요.";
    cols.size = body.size;
  }
  if (body.folderId !== undefined) {
    if (body.folderId !== null && !(typeof body.folderId === "string" && (await folderExists(db, body.folderId)))) return "폴더를 찾지 못했어요.";
    cols.folder_id = body.folderId;
  }
  if (body.name !== undefined) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 200) return "할 일 이름을 200자 안으로 적어 주세요.";
    cols.name = name;
  }
  return cols;
}

async function patchTask(env: Env, id: string, body: Record<string, unknown>) {
  const old = await getTask(env.DB, id);
  if (!old) return fail(404, "이 할 일을 찾지 못했어요. 새로고침해 주세요.");
  const cols = await taskPatchCols(env.DB, old, body, today());
  if (typeof cols === "string") return fail(400, cols);
  if (Object.keys(cols).length === 0) return fail(400, "바꿀 내용이 없어요.");
  await updateRow(env.DB, "tasks", "id", id, cols);
  return json({ task: await getTask(env.DB, id) });
}

const blankTask = (name: string, day: string): Task => ({
  id: newId(),
  name,
  createdAt: day,
  state: "할 일",
  now: false,
  deadline: null,
  firstDeadline: null,
  completedAt: null,
  size: null,
  folderId: null,
  areaId: null,
  parentId: null,
});

async function createTask(env: Env, body: Record<string, unknown>) {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 200) return fail(400, "할 일 이름을 200자 안으로 적어 주세요.");
  const t = blankTask(name, today());
  if (isState(body.state)) t.state = body.state;
  if (typeof body.folderId === "string") {
    if (!(await folderExists(env.DB, body.folderId))) return fail(400, "폴더를 찾지 못했어요.");
    t.folderId = body.folderId;
  }
  if (isDay(body.deadline)) t.deadline = t.firstDeadline = body.deadline;
  if (body.now === true) t.now = true;
  if (isSize(body.size)) t.size = body.size;
  await insertTask(env.DB, t);
  return json({ task: t }, 201);
}

/** AI 구슬: 플래너를 읽고 짧게 답해요. 아무것도 바꾸지 않아요. */
async function askAi(env: Env, body: Record<string, unknown>) {
  const mode = (ASK_MODES as readonly unknown[]).includes(body.mode) ? (body.mode as AskMode) : "free";
  const question = typeof body.question === "string" ? body.question.trim().slice(0, 500) : "";
  if ((mode === "free" || mode === "split") && !question) return fail(400, mode === "split" ? "쪼갤 할 일을 적어 주세요." : "물어볼 내용을 적어 주세요.");
  if (!env.AI) return fail(503, "AI가 아직 연결되지 않았어요.");
  try {
    const answer = await ask(env, mode, question, planContext(await loadSnapshot(env.DB)));
    if (!answer) return fail(502, "AI가 답을 못 했어요. 잠시 뒤 다시 물어봐 주세요.");
    return json({ answer });
  } catch {
    return fail(502, "AI가 지금 바빠요(무료 한도를 넘었거나 오래 걸렸어요). 잠시 뒤 다시 물어봐 주세요.");
  }
}

/** 25분 집중 타이머가 끝나거나 멈추면 한 줄 남겨요. */
async function addFocus(env: Env, body: Record<string, unknown>) {
  const minutes = Number(body.minutes);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180) return fail(400, "집중 시간은 1~180분이에요.");
  let taskId: string | null = null;
  if (typeof body.taskId === "string" && body.taskId) {
    if (!(await getTask(env.DB, body.taskId))) return fail(400, "할 일을 찾지 못했어요.");
    taskId = body.taskId;
  }
  const row = { id: newId(), task_id: taskId, date: today(), minutes };
  await env.DB.prepare("INSERT INTO focus (id, task_id, date, minutes) VALUES (?, ?, ?, ?)").bind(row.id, row.task_id, row.date, row.minutes).run();
  return json({ focus: toFocus(row) }, 201);
}

async function classifyCapture(env: Env, body: Record<string, unknown>) {
  const text = typeof body.text === "string" ? body.text : "";
  if (!text.trim()) return fail(400, "붙여넣은 내용이 없어요.");
  if (text.length > 5000) return fail(400, "한 번에 5,000자까지 넣을 수 있어요.");
  const folders = ((await env.DB.prepare("SELECT * FROM folders").all()).results as any[]).map(toFolder);
  return json(await classify(env, text, folders));
}

async function commitCapture(env: Env, body: Record<string, unknown>) {
  const items = Array.isArray(body.items) ? body.items : null;
  if (!items || items.length === 0 || items.length > 50) return fail(400, "넣을 줄을 1~50개로 보내 주세요.");
  const folderIds = new Set(((await env.DB.prepare("SELECT id FROM folders").all()).results as any[]).map((r) => r.id as string));
  for (const it of items as any[]) {
    if (!it || typeof it.text !== "string" || !it.text.trim() || it.text.length > 200) return fail(400, "줄마다 200자 안으로 적어 주세요.");
    if (it.kind !== "task" && it.kind !== "memo") return fail(400, "할 일인지 메모인지 정해 주세요.");
    if (!(it.folderId === null || it.folderId === undefined || (typeof it.folderId === "string" && folderIds.has(it.folderId)))) return fail(400, "폴더를 찾지 못했어요.");
  }
  const day = today();
  const tasks: Task[] = [];
  const memos: Memo[] = [];
  const stmts: D1PreparedStatement[] = [];
  for (const it of items as any[]) {
    if (it.kind === "task") {
      const t = { ...blankTask(it.text.trim(), day), state: "보관함" as State, folderId: it.folderId ?? null };
      tasks.push(t);
      stmts.push(taskStmt(env.DB, t));
    } else {
      const m: Memo = { id: newId(), name: it.text.trim(), type: CAPTURE_MEMO_TYPE, createdAt: day, folderId: it.folderId ?? null };
      memos.push(m);
      stmts.push(env.DB.prepare("INSERT INTO memos (id, name, type, created_at, folder_id) VALUES (?, ?, ?, ?, ?)").bind(m.id, m.name, m.type, m.createdAt, m.folderId));
    }
  }
  // 한 묶음으로 넣어서, 실패하면 하나도 안 들어가요. 화면은 그대로 폰에 두었다가 다시 보내요.
  await env.DB.batch(stmts);
  return json({ tasks, memos, failed: 0, failedIdx: [] }, 201);
}

async function patchMemo(env: Env, id: string, body: Record<string, unknown>) {
  const r = await env.DB.prepare("SELECT id FROM memos WHERE id = ?").bind(id).first();
  if (!r) return fail(404, "이 메모를 찾지 못했어요. 새로고침해 주세요.");
  if (body.done !== true) return fail(400, "바꿀 내용이 없어요.");
  await updateRow(env.DB, "memos", "id", id, { done: 1 });
  return json({ ok: true });
}

async function patchTodayReview(env: Env, body: Record<string, unknown>) {
  const cols: Record<string, unknown> = {};
  for (const k of ["keep", "problem", "try"] as const) {
    const v = body[k];
    if (typeof v === "string") {
      if (v.length > 2000) return fail(400, "회고는 칸마다 2,000자 안으로 적어 주세요.");
      cols[k] = v;
    }
  }
  const habits: Record<string, boolean> = {};
  if (body.habits && typeof body.habits === "object") {
    for (const [k, v] of Object.entries(body.habits as Record<string, unknown>)) {
      if ((HABIT_KEYS as readonly string[]).includes(k) && typeof v === "boolean") {
        cols[k] = v ? 1 : 0;
        habits[k] = v;
      }
    }
  }
  if (body.energy !== undefined) {
    if (!(body.energy === null || (ENERGIES as unknown[]).includes(body.energy))) return fail(400, "에너지는 풀·보통·저전력 중에서 골라 주세요.");
    cols.energy = body.energy;
  }
  if (Object.keys(cols).length === 0) return fail(400, "바꿀 내용이 없어요.");
  const day = today();
  await ensureDay(env.DB, day);
  await updateRow(env.DB, "days", "date", day, cols);
  const review = toDay((await env.DB.prepare("SELECT * FROM days WHERE date = ?").bind(day).first())!);
  const tasks = await syncHabitTasks(env.DB, habits, day);
  return json({ review, tasks });
}

/** 습관을 체크하면 그 습관 폴더에 오늘 끝낸 할 일을 하나 만들고, 끄면 지워요.
 * 시즌 티어가 습관 폴더 할 일 7개마다 30점을 주니까 체크가 티어에 들어가요. 돌려주는 건 오늘 습관 할 일 전부예요. */
export async function syncHabitTasks(db: D1Database, habits: Record<string, boolean>, day: string): Promise<Task[]> {
  for (const [k, v] of Object.entries(habits)) {
    const folderId = HABIT_FOLDERS[k as keyof typeof HABIT_FOLDERS];
    if (!folderId) continue;
    const mine = await db.prepare("SELECT id FROM tasks WHERE folder_id = ? AND completed_at = ?").bind(folderId, day).all();
    if (v && mine.results.length === 0) {
      const label = HABIT_LABEL[k as keyof typeof HABIT_LABEL];
      await insertTask(db, { ...blankTask(`${label} ${day}`, day), state: "완료", completedAt: day, folderId });
    } else if (!v && mine.results.length) {
      await db.prepare("DELETE FROM tasks WHERE folder_id = ? AND completed_at = ?").bind(folderId, day).run();
    }
  }
  const ids = Object.values(HABIT_FOLDERS);
  const rows = await db
    .prepare(`SELECT * FROM tasks WHERE completed_at = ? AND folder_id IN (${ids.map(() => "?").join(", ")})`)
    .bind(day, ...ids)
    .all();
  return (rows.results as any[]).map(toTask);
}

/** 주·달·분기·년 회고 쓰기: 세 줄, 하이라이트, 만족도, 다 썼음 */
async function patchPeriodReview(env: Env, id: string, body: Record<string, unknown>) {
  const old = await env.DB.prepare("SELECT id FROM periods WHERE id = ?").bind(id).first();
  if (!old) return fail(404, "이 회고를 찾지 못했어요. 새로고침해 주세요.");
  const cols: Record<string, unknown> = {};
  for (const k of ["keep", "problem", "try", "highlight"] as const) {
    const v = body[k];
    if (v === undefined) continue;
    if (typeof v !== "string" || v.length > 2000) return fail(400, "회고는 칸마다 2,000자 안으로 적어 주세요.");
    cols[k] = v;
  }
  if (body.score !== undefined) {
    const v = body.score;
    if (!(v === null || (typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 10))) return fail(400, "만족도는 1~10으로 골라 주세요.");
    cols.score = v;
  }
  if (body.done !== undefined) {
    if (typeof body.done !== "boolean") return fail(400, "다 썼는지 값이 맞지 않아요.");
    cols.done = body.done ? 1 : 0;
  }
  if (Object.keys(cols).length === 0) return fail(400, "바꿀 내용이 없어요.");
  await updateRow(env.DB, "periods", "id", id, cols);
  return json({ review: toPeriod((await env.DB.prepare("SELECT * FROM periods WHERE id = ?").bind(id).first())!) });
}

/** 폴더 만들기·고치기 (노션에서 하던 일) */
async function folderCols(env: Env, body: Record<string, unknown>, selfId: string | null): Promise<Record<string, unknown> | string> {
  const cols: Record<string, unknown> = {};
  if (body.name !== undefined) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 100) return "폴더 이름을 100자 안으로 적어 주세요.";
    cols.name = name;
  }
  if (body.goal !== undefined) {
    if (typeof body.goal !== "string" || body.goal.length > 300) return "목표는 300자 안으로 적어 주세요.";
    cols.goal = body.goal.trim();
  }
  if (body.areaId !== undefined) {
    if (body.areaId !== null && !(typeof body.areaId === "string" && (await areaExists(env.DB, body.areaId)))) return "분야를 찾지 못했어요.";
    cols.area_id = body.areaId;
  }
  if (body.parentId !== undefined) {
    if (body.parentId !== null && (body.parentId === selfId || !(typeof body.parentId === "string" && (await folderExists(env.DB, body.parentId))))) return "위 폴더를 찾지 못했어요.";
    cols.parent_id = body.parentId;
  }
  for (const [k, col] of [
    ["start", "start_date"],
    ["end", "end_date"],
  ] as const) {
    if (body[k] === undefined) continue;
    if (!(body[k] === null || isDay(body[k]))) return "날짜 형식이 맞지 않아요.";
    cols[col] = body[k];
  }
  if (body.habits !== undefined) {
    if (typeof body.habits !== "boolean") return "습관 폴더 값이 맞지 않아요.";
    cols.habits = body.habits ? 1 : 0;
  }
  // 기간은 바꾼 값과 이미 있던 값을 합쳐서 확인해요.
  const old = selfId ? await env.DB.prepare("SELECT start_date, end_date FROM folders WHERE id = ?").bind(selfId).first<any>() : null;
  const s = (cols.start_date !== undefined ? cols.start_date : old?.start_date) as string | null | undefined;
  const e = (cols.end_date !== undefined ? cols.end_date : old?.end_date) as string | null | undefined;
  if (s && e && e < s) return "끝나는 날이 시작하는 날보다 빨라요.";
  return cols;
}

async function createFolder(env: Env, body: Record<string, unknown>) {
  if (typeof body.name !== "string" || !body.name.trim()) return fail(400, "폴더 이름을 적어 주세요.");
  const cols = await folderCols(env, body, null);
  if (typeof cols === "string") return fail(400, cols);
  const f: Folder = {
    id: newId(),
    name: cols.name as string,
    goal: (cols.goal as string) ?? "",
    areaId: (cols.area_id as string | null) ?? null,
    parentId: (cols.parent_id as string | null) ?? null,
    start: (cols.start_date as string | null) ?? null,
    end: (cols.end_date as string | null) ?? null,
    habits: cols.habits === 1,
  };
  await folderStmt(env.DB, f, today()).run();
  return json({ folder: f }, 201);
}

async function patchFolder(env: Env, id: string, body: Record<string, unknown>) {
  if (!(await folderExists(env.DB, id))) return fail(404, "이 폴더를 찾지 못했어요. 새로고침해 주세요.");
  const cols = await folderCols(env, body, id);
  if (typeof cols === "string") return fail(400, cols);
  if (Object.keys(cols).length === 0) return fail(400, "바꿀 내용이 없어요.");
  await updateRow(env.DB, "folders", "id", id, cols);
  return json({ folder: toFolder((await env.DB.prepare("SELECT * FROM folders WHERE id = ?").bind(id).first())!) });
}

// ── 지우기·휴지통 (2026-12-29) ──
// 지우면 원래 줄을 그대로 휴지통 한 줄(data)에 담고 표에서 빼요. 되살리면 그 줄을 다시 넣어요.
const TABLE_COLS: Record<"folders" | "tasks", string[]> = {
  folders: ["id", "name", "goal", "area_id", "parent_id", "start_date", "end_date", "habits", "created_at"],
  tasks: ["id", "name", "created_at", "state", "now", "deadline", "first_deadline", "completed_at", "size", "folder_id", "area_id", "parent_id"],
};
type Row = Record<string, any>;
interface TrashData {
  folders: Row[];
  tasks: Row[];
  moved: { id: string; folder_id: string | null; state: string | null; area_id: string | null }[];
  memos: { id: string; folder_id: string | null }[];
}
const inIds = "(SELECT value FROM json_each(?))";
const rowsOf = async (db: D1Database, sql: string, ids: string[]) => (ids.length ? ((await db.prepare(sql).bind(JSON.stringify(ids)).all()).results as Row[]) : []);
const isId = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 64;

async function trashSomething(env: Env, body: Record<string, unknown>) {
  const kind = body.kind as TrashKind;
  if (kind !== "task" && kind !== "folder") return fail(400, "지울 종류가 맞지 않아요.");
  if (!isId(body.id)) return fail(400, "지울 것을 찾지 못했어요.");
  const id = body.id;
  const keepTasks = body.keepTasks === true;
  const db = env.DB;
  const [fr, tr] = await db.batch([db.prepare("SELECT id, name, parent_id, area_id, habits FROM folders"), db.prepare("SELECT id, name, folder_id, parent_id FROM tasks")]);
  const fRows = fr.results as Row[];
  const tRows = tr.results as Row[];
  const me = (kind === "task" ? tRows : fRows).find((r) => r.id === id);
  if (!me) return fail(404, kind === "task" ? "이 할 일을 찾지 못했어요. 새로고침해 주세요." : "이 폴더를 찾지 못했어요. 새로고침해 주세요.");
  const plan = trashPlan(
    fRows.map((r) => ({ id: r.id, parentId: r.parent_id ?? null })),
    tRows.map((r) => ({ id: r.id, folderId: r.folder_id ?? null, parentId: r.parent_id ?? null })),
    kind,
    id,
    keepTasks,
  );
  // 습관 체크가 쓰는 폴더는 지우면 습관 점수가 갈 곳이 없어져서 막아요.
  const habitIds = new Set(Object.values(HABIT_FOLDERS));
  if (plan.folderIds.some((f) => habitIds.has(f) || fRows.find((r) => r.id === f)?.habits)) return fail(400, "습관 폴더는 지울 수 없어요. 습관 폴더 표시를 먼저 끄면 지울 수 있어요.");

  const [folders, tasks, moved, memos] = await Promise.all([
    rowsOf(db, `SELECT * FROM folders WHERE id IN ${inIds}`, plan.folderIds),
    rowsOf(db, `SELECT * FROM tasks WHERE id IN ${inIds}`, plan.taskIds),
    rowsOf(db, `SELECT id, folder_id, state, area_id FROM tasks WHERE id IN ${inIds}`, plan.moveIds),
    rowsOf(db, `SELECT id, folder_id FROM memos WHERE folder_id IN ${inIds}`, plan.folderIds),
  ]);
  const data: TrashData = {
    folders,
    tasks,
    moved: moved.map((r) => ({ id: r.id, folder_id: r.folder_id ?? null, state: r.state ?? null, area_id: r.area_id ?? null })),
    memos: memos.map((r) => ({ id: r.id, folder_id: r.folder_id ?? null })),
  };
  // 보관함으로 옮기는 할 일은 원래 폴더의 분야를 넘겨받아서 티어 점수가 그대로예요 (하위 폴더는 위 폴더 분야까지 찾아봐요).
  const areaOf = (fid: string): string | null => {
    let f = fRows.find((r) => r.id === fid);
    for (let i = 0; f && i < 20; i++) {
      if (f.area_id) return f.area_id;
      f = fRows.find((r) => r.id === f!.parent_id);
    }
    return null;
  };
  const trashId = newId();
  const day = today();
  const stmts: D1PreparedStatement[] = [
    db
      .prepare("INSERT INTO trash (id, kind, name, deleted_at, tasks, folders, data) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(trashId, kind, String(me.name ?? ""), day, tasks.length, folders.length, JSON.stringify(data)),
  ];
  for (const fid of keepTasks ? plan.folderIds : [])
    stmts.push(
      db
        .prepare(
          "UPDATE tasks SET folder_id = NULL, area_id = COALESCE(area_id, ?), state = CASE WHEN completed_at IS NULL AND (state IS NULL OR state NOT IN ('완료', '취소')) THEN '보관함' ELSE state END WHERE folder_id = ?",
        )
        .bind(areaOf(fid), fid),
    );
  if (plan.taskIds.length) stmts.push(db.prepare(`DELETE FROM tasks WHERE id IN ${inIds}`).bind(JSON.stringify(plan.taskIds)));
  if (plan.folderIds.length) {
    stmts.push(db.prepare(`DELETE FROM folders WHERE id IN ${inIds}`).bind(JSON.stringify(plan.folderIds)));
    stmts.push(db.prepare(`UPDATE memos SET folder_id = NULL WHERE folder_id IN ${inIds}`).bind(JSON.stringify(plan.folderIds)));
  }
  await db.batch(stmts);
  return json({ item: toTrash({ id: trashId, kind, name: me.name, deleted_at: day, tasks: tasks.length, folders: folders.length }), moved: plan.moveIds.length }, 201);
}

async function restoreTrash(env: Env, id: string) {
  const db = env.DB;
  const row = await db.prepare("SELECT * FROM trash WHERE id = ?").bind(id).first<Row>();
  if (!row) return fail(404, "휴지통에서 찾지 못했어요. 이미 되살렸거나 30일이 지났을 수 있어요.");
  let data: TrashData;
  try {
    data = JSON.parse(row.data);
  } catch {
    return fail(500, "휴지통 내용을 읽지 못했어요.");
  }
  const [fr, tr] = await db.batch([db.prepare("SELECT id FROM folders"), db.prepare("SELECT id FROM tasks")]);
  const folderIds = new Set([...(fr.results as Row[]).map((r) => r.id), ...(data.folders ?? []).map((r) => r.id)]);
  const taskIds = new Set([...(tr.results as Row[]).map((r) => r.id), ...(data.tasks ?? []).map((r) => r.id)]);
  // 그사이 위 폴더나 위 할 일이 없어졌으면 맨 위로 돌아와요.
  const insert = (table: "folders" | "tasks", r: Row) => {
    const cols = TABLE_COLS[table];
    return db.prepare(`INSERT OR IGNORE INTO ${table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`).bind(...cols.map((c) => r[c] ?? null));
  };
  const stmts: D1PreparedStatement[] = [
    ...(data.folders ?? []).map((r) => insert("folders", { ...r, parent_id: r.parent_id && folderIds.has(r.parent_id) ? r.parent_id : null })),
    ...(data.tasks ?? []).map((r) => insert("tasks", { ...r, folder_id: r.folder_id && folderIds.has(r.folder_id) ? r.folder_id : null, parent_id: r.parent_id && taskIds.has(r.parent_id) ? r.parent_id : null })),
    // 보관함으로 옮겼던 할 일은 아직 폴더가 없을 때만 원래 폴더로 돌려놔요 (그사이 다른 폴더에 넣었으면 그대로 둬요).
    ...(data.moved ?? []).map((m) => db.prepare("UPDATE tasks SET folder_id = ?, state = ?, area_id = ? WHERE id = ? AND folder_id IS NULL").bind(m.folder_id, m.state, m.area_id, m.id)),
    ...(data.memos ?? []).map((m) => db.prepare("UPDATE memos SET folder_id = ? WHERE id = ? AND folder_id IS NULL").bind(m.folder_id, m.id)),
    db.prepare("DELETE FROM trash WHERE id = ?").bind(id),
  ];
  await db.batch(stmts);
  return json({ ok: true, tasks: (data.tasks ?? []).length, folders: (data.folders ?? []).length });
}

async function purgeTrash(env: Env, id: string | null) {
  const r = id ? await env.DB.prepare("DELETE FROM trash WHERE id = ?").bind(id).run() : await env.DB.prepare("DELETE FROM trash").run();
  return json({ ok: true, removed: r.meta?.changes ?? 0 });
}

// ── 백업 받기·가져오기 ──
export const BACKUP_KIND = "hangeoreum-backup";

async function exportAll(env: Env) {
  const all = (sql: string) => env.DB.prepare(sql);
  const [areas, folders, tasks, memos, days, periods, uploads, history, focus] = await env.DB.batch([
    all("SELECT * FROM areas ORDER BY sort, name"),
    all("SELECT * FROM folders ORDER BY created_at"),
    all("SELECT * FROM tasks ORDER BY created_at"),
    all("SELECT * FROM memos ORDER BY created_at"),
    all("SELECT * FROM days ORDER BY date"),
    all("SELECT * FROM periods ORDER BY start_date"),
    all("SELECT * FROM uploads ORDER BY date"),
    all("SELECT data FROM history ORDER BY date"),
    all("SELECT * FROM focus ORDER BY date"),
  ]);
  const day = today();
  const body = {
    kind: BACKUP_KIND,
    version: 1,
    exportedAt: new Date().toISOString(),
    areas: (areas.results as any[]).map((r, i) => ({ id: r.id, name: r.name, sort: r.sort ?? i })),
    folders: (folders.results as any[]).map((r) => ({ ...toFolder(r), createdAt: r.created_at })),
    tasks: (tasks.results as any[]).map(toTask),
    memos: (memos.results as any[]).map((r) => ({ ...toMemo(r), done: r.done === 1 })),
    days: (days.results as any[]).map(toDay),
    periods: (periods.results as any[]).map(toPeriod),
    uploads: (uploads.results as any[]).map((r) => ({ id: r.id, date: r.date, areaIds: JSON.parse(r.area_ids || "[]") })),
    history: (history.results as any[]).map((r) => JSON.parse(r.data)),
    focus: (focus.results as any[]).map(toFocus),
  };
  return json(body, 200, { "Content-Disposition": `attachment; filename="hangeoreum-backup-${day}.json"` });
}

const str = (v: unknown, max = 2000) => (typeof v === "string" ? v.slice(0, max) : "");
const strOrNull = (v: unknown, max = 200) => (typeof v === "string" && v ? v.slice(0, max) : null);
const dayOrNull = (v: unknown) => (isDay(v) ? v : null);
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const IMPORT_LIMIT = 20000;

/** 백업이나 노션에서 옮긴 파일을 넣어요. 이미 데이터가 있으면 replace=true 일 때만 지우고 넣어요. */
async function importAll(env: Env, body: Record<string, unknown>) {
  if (body.kind !== BACKUP_KIND) return fail(400, "한 걸음 백업 파일이 아니에요.");
  const total = ["areas", "folders", "tasks", "memos", "days", "periods", "uploads", "history", "focus"].reduce((s, k) => s + arr(body[k]).length, 0);
  if (total === 0) return fail(400, "파일에 넣을 내용이 없어요.");
  if (total > IMPORT_LIMIT) return fail(400, "한 번에 넣기엔 파일이 너무 커요.");
  const existing = await env.DB.prepare("SELECT (SELECT count(*) FROM tasks) + (SELECT count(*) FROM folders) AS n").first<{ n: number }>();
  if ((existing?.n ?? 0) > 0 && body.replace !== true) return fail(409, "이미 데이터가 있어요. 지금 데이터를 지우고 넣으려면 덮어쓰기를 골라 주세요.");

  const db = env.DB;
  const stmts: D1PreparedStatement[] = [];
  if (body.replace === true) for (const t of ["areas", "folders", "tasks", "memos", "days", "periods", "uploads", "history", "focus", "trash"]) stmts.push(db.prepare(`DELETE FROM ${t}`));
  for (const [i, a] of arr(body.areas).entries()) {
    if (typeof a?.id !== "string" || typeof a?.name !== "string") continue;
    stmts.push(db.prepare("INSERT OR REPLACE INTO areas (id, name, sort) VALUES (?, ?, ?)").bind(a.id, str(a.name, 100), Number.isInteger(a.sort) ? a.sort : i));
  }
  for (const f of arr(body.folders)) {
    if (typeof f?.id !== "string" || typeof f?.name !== "string") continue;
    stmts.push(
      folderStmt(
        db,
        { id: f.id, name: str(f.name, 100), goal: str(f.goal, 300), areaId: strOrNull(f.areaId), parentId: strOrNull(f.parentId), start: dayOrNull(f.start), end: dayOrNull(f.end), habits: f.habits === true },
        dayOrNull(f.createdAt) ?? today(),
      ),
    );
  }
  for (const t of arr(body.tasks)) {
    if (typeof t?.id !== "string") continue;
    stmts.push(
      taskStmt(db, {
        id: t.id,
        name: str(t.name, 200),
        createdAt: dayOrNull(t.createdAt) ?? today(),
        state: isState(t.state) ? t.state : null,
        now: t.now === true,
        deadline: dayOrNull(t.deadline),
        firstDeadline: dayOrNull(t.firstDeadline),
        completedAt: dayOrNull(t.completedAt),
        size: isSize(t.size) ? t.size : null,
        folderId: strOrNull(t.folderId),
        areaId: strOrNull(t.areaId),
        parentId: strOrNull(t.parentId),
      }),
    );
  }
  for (const m of arr(body.memos)) {
    if (typeof m?.id !== "string" || typeof m?.name !== "string") continue;
    stmts.push(
      db
        .prepare("INSERT OR REPLACE INTO memos (id, name, type, created_at, folder_id, done) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(m.id, str(m.name, 200), strOrNull(m.type, 50), dayOrNull(m.createdAt) ?? today(), strOrNull(m.folderId), m.done === true ? 1 : 0),
    );
  }
  for (const d of arr(body.days)) {
    if (!isDay(d?.date)) continue;
    const habits = Object.fromEntries(HABIT_KEYS.map((k) => [k, d.habits?.[k] === true])) as DayReview["habits"];
    stmts.push(
      dayStmt(db, {
        id: typeof d.id === "string" ? d.id : newId(),
        date: d.date,
        keep: str(d.keep),
        problem: str(d.problem),
        try: str(d.try),
        habits,
        energy: (ENERGIES as unknown[]).includes(d.energy) ? d.energy : null,
      }),
    );
  }
  for (const p of arr(body.periods)) {
    if (typeof p?.id !== "string" || !["week", "month", "quarter", "year"].includes(p.kind) || !isDay(p.start) || !isDay(p.end)) continue;
    const pr: PeriodReview = {
      id: p.id,
      kind: p.kind,
      name: str(p.name, 100),
      start: p.start,
      end: p.end,
      keep: str(p.keep),
      problem: str(p.problem),
      try: str(p.try),
      highlight: str(p.highlight),
      score: Number.isInteger(p.score) ? p.score : null,
      done: p.done === true,
      tier: str(p.tier, 4000),
    };
    // 같은 기간 줄이 이미 있으면(오늘 화면을 먼저 연 경우) 옮겨 온 줄로 바꿔요.
    stmts.push(db.prepare("DELETE FROM periods WHERE kind = ? AND start_date = ? AND id <> ?").bind(pr.kind, pr.start, pr.id));
    stmts.push(periodStmt(db, pr));
  }
  for (const u of arr(body.uploads)) {
    if (typeof u?.id !== "string" || !isDay(u.date)) continue;
    stmts.push(db.prepare("INSERT OR REPLACE INTO uploads (id, date, area_ids) VALUES (?, ?, ?)").bind(u.id, u.date, JSON.stringify(arr(u.areaIds).filter((x) => typeof x === "string"))));
  }
  for (const h of arr(body.history)) {
    if (!isDay(h?.date)) continue;
    stmts.push(db.prepare("INSERT OR REPLACE INTO history (date, data) VALUES (?, ?)").bind(h.date, JSON.stringify(h)));
  }
  for (const f of arr(body.focus)) {
    if (typeof f?.id !== "string" || !isDay(f.date) || !Number.isInteger(f.minutes) || f.minutes < 1 || f.minutes > 180) continue;
    stmts.push(db.prepare("INSERT OR REPLACE INTO focus (id, task_id, date, minutes) VALUES (?, ?, ?, ?)").bind(f.id, strOrNull(f.taskId), f.date, f.minutes));
  }
  // D1 batch 는 한 묶음이 한 번에 들어가요. 너무 길면 나눠서 넣어요.
  for (let i = 0; i < stmts.length; i += 200) await db.batch(stmts.slice(i, i + 200));
  const counts = { folders: arr(body.folders).length, tasks: arr(body.tasks).length, days: arr(body.days).length, periods: arr(body.periods).length, memos: arr(body.memos).length };
  return json({ ok: true, counts }, 201);
}

const ID = "([0-9a-f-]{32,36})";

export async function handleApi(req: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
  const auth = await verifyAccess(req, env);
  if (!auth.ok) return fail(auth.reason === "not_configured" ? 503 : 403, "들어올 수 없어요.");
  if (!env.DB) return fail(503, "D1 데이터베이스가 아직 연결되지 않았어요.");
  try {
    await ensureSchema(env.DB);
  } catch {
    return fail(503, "D1 표를 준비하지 못했어요. 잠시 뒤 다시 열어 주세요.");
  }

  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, "");
  const method = req.method.toUpperCase();
  const writing = method !== "GET" && method !== "HEAD";
  if (writing && !sameOrigin(req)) return fail(403, "들어올 수 없어요.");
  const m = (re: string) => path.match(new RegExp(`^${re}$`, "i"));

  try {
    if (method === "GET" && path === "/api/health") return json({ ok: true, email: auth.email });
    if (method === "GET" && path === "/api/snapshot") return json(await loadSnapshot(env.DB));
    if (method === "GET" && path === "/api/export") return await exportAll(env);
    if (writing) {
      if (method === "POST" && path === "/api/refresh") return json(await loadSnapshot(env.DB));
      const body = await readBody(req);
      if (!body) return fail(400, "요청 형식이 맞지 않아요.");
      let k: RegExpMatchArray | null;
      if (method === "PATCH" && (k = m(`/api/tasks/${ID}`))) return await patchTask(env, k[1], body);
      if (method === "POST" && path === "/api/tasks") return await createTask(env, body);
      if (method === "POST" && path === "/api/focus") return await addFocus(env, body);
      if (method === "POST" && path === "/api/ai/ask") return await askAi(env, body);
      if (method === "POST" && path === "/api/capture/classify") return await classifyCapture(env, body);
      if (method === "POST" && path === "/api/capture/commit") return await commitCapture(env, body);
      if (method === "PATCH" && (k = m(`/api/memos/${ID}`))) return await patchMemo(env, k[1], body);
      if (method === "PATCH" && path === "/api/review/today") return await patchTodayReview(env, body);
      if (method === "PATCH" && (k = m(`/api/reviews/${ID}`))) return await patchPeriodReview(env, k[1], body);
      if (method === "POST" && path === "/api/folders") return await createFolder(env, body);
      if (method === "PATCH" && (k = m(`/api/folders/${ID}`))) return await patchFolder(env, k[1], body);
      if (method === "POST" && path === "/api/import") return await importAll(env, body);
      if (method === "POST" && path === "/api/trash") return await trashSomething(env, body);
      if (method === "POST" && path === "/api/trash/empty") return await purgeTrash(env, null);
      if (method === "POST" && (k = m(`/api/trash/${ID}/restore`))) return await restoreTrash(env, k[1]);
      if (method === "POST" && (k = m(`/api/trash/${ID}/purge`))) return await purgeTrash(env, k[1]);
    }
    return fail(404, "없는 주소예요.");
  } catch {
    return fail(500, "저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  }
}
