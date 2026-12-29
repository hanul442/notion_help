// D1 표 ↔ 화면 데이터. 화면은 늘 이 파일이 만든 묶음(Snapshot) 하나를 받아요.
import { DAY_REVIEW_DAYS, HISTORY_KEEP, MEMO_LIMIT, PERIOD_REVIEW_DAYS } from "./schema";
import { addDays, dayNumber, localDay, weekStart } from "../shared/dates";
import { prevSeason, scoreMap, seasonLabel, seasonOf, seasonRange, seasonScores, tierOf } from "../shared/tier";
import { statPoint } from "../shared/analytics";
import { trashCutoff, type TrashItem, type TrashKind } from "../shared/trash";
import {
  ENERGIES,
  HABIT_KEYS,
  SIZE_ORDER,
  STATES,
  type Area,
  type DayReview,
  type Energy,
  type Folder,
  type HabitKey,
  type Memo,
  type PeriodKind,
  type PeriodReview,
  type Size,
  type Snapshot,
  type StatPoint,
  type State,
  type Task,
  type Upload, type FocusSession,
} from "../shared/types";

type Row = Record<string, any>;
const b = (v: unknown) => v === 1 || v === true || v === "1";

export const toArea = (r: Row): Area => ({ id: r.id, name: r.name });

export const toFolder = (r: Row): Folder => ({
  id: r.id,
  name: r.name,
  goal: r.goal ?? "",
  areaId: r.area_id ?? null,
  parentId: r.parent_id ?? null,
  start: r.start_date ?? null,
  end: r.end_date ?? null,
  habits: b(r.habits),
});

export const toTask = (r: Row): Task => ({
  id: r.id,
  name: r.name ?? "",
  createdAt: r.created_at,
  state: (STATES as string[]).includes(r.state) ? (r.state as State) : null,
  now: b(r.now),
  deadline: r.deadline ?? null,
  firstDeadline: r.first_deadline ?? null,
  completedAt: r.completed_at ?? null,
  size: (SIZE_ORDER as string[]).includes(r.size) ? (r.size as Size) : null,
  folderId: r.folder_id ?? null,
  areaId: r.area_id ?? null,
  parentId: r.parent_id ?? null,
});

export const toMemo = (r: Row): Memo => ({ id: r.id, name: r.name, type: r.type ?? null, createdAt: r.created_at, folderId: r.folder_id ?? null });

export const toDay = (r: Row): DayReview => ({
  id: r.id,
  date: r.date,
  keep: r.keep ?? "",
  problem: r.problem ?? "",
  try: r.try ?? "",
  habits: Object.fromEntries(HABIT_KEYS.map((k) => [k, b(r[k])])) as Record<HabitKey, boolean>,
  energy: (ENERGIES as string[]).includes(r.energy) ? (r.energy as Energy) : null,
});

export const toPeriod = (r: Row): PeriodReview => ({
  id: r.id,
  kind: r.kind as PeriodKind,
  name: r.name,
  start: r.start_date,
  end: r.end_date,
  keep: r.keep ?? "",
  problem: r.problem ?? "",
  try: r.try ?? "",
  highlight: r.highlight ?? "",
  score: r.score ?? null,
  done: b(r.done),
  tier: r.tier ?? "",
});

const toUpload = (r: Row): Upload => ({ id: r.id, date: r.date, areaIds: safeJson(r.area_ids, []) });
export const toFocus = (r: Row): FocusSession => ({ id: r.id, taskId: r.task_id ?? null, date: r.date, minutes: Number(r.minutes) || 0 });

function safeJson<T>(s: unknown, fallback: T): T {
  try {
    return typeof s === "string" ? (JSON.parse(s) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const newId = () => crypto.randomUUID();

export const toTrash = (r: Row): TrashItem => ({ id: r.id, kind: r.kind as TrashKind, name: r.name ?? "", deletedAt: r.deleted_at, tasks: Number(r.tasks) || 0, folders: Number(r.folders) || 0 });

// ── 회고 기간 ──
/** ISO 주 번호 (월요일 시작, 그 주 목요일이 속한 해) */
export function isoWeek(d: string): { year: number; week: number } {
  const thu = addDays(weekStart(d), 3);
  const year = +thu.slice(0, 4);
  const jan4 = `${year}-01-04`;
  const week = Math.round((dayNumber(weekStart(thu)) - dayNumber(weekStart(jan4))) / 7) + 1;
  return { year, week };
}

function monthEnd(d: string): string {
  const y = +d.slice(0, 4);
  const m = +d.slice(5, 7);
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  return addDays(next, -1);
}

/** 오늘이 들어 있는 주·달·분기·년 기간 */
export function currentPeriods(today: string): { kind: PeriodKind; name: string; start: string; end: string }[] {
  const ws = weekStart(today);
  const w = isoWeek(today);
  const ms = `${today.slice(0, 7)}-01`;
  const me = monthEnd(today);
  const season = seasonOf(today);
  const q = seasonRange(season);
  return [
    { kind: "week", name: `${w.year}-W${String(w.week).padStart(2, "0")}`, start: ws, end: addDays(ws, 6) },
    { kind: "month", name: today.slice(0, 7), start: ms, end: me },
    { kind: "quarter", name: `${today.slice(0, 4)} Q${season.slice(-1)}`, start: q.start, end: q.end },
    { kind: "year", name: today.slice(0, 4), start: `${today.slice(0, 4)}-01-01`, end: `${today.slice(0, 4)}-12-31` },
  ];
}

/** 시즌 티어 한 줄 요약 (회고의 티어 기록 칸) */
export function tierLine(s: Pick<Snapshot, "areas" | "folders" | "tasks" | "uploads">, today: string): string {
  const season = seasonOf(today);
  const scores = seasonScores(s, season);
  const total = scores.reduce((a, x) => a + x.score, 0);
  return `${seasonLabel(season)} 시즌 · 합계 ${total}점\n` + scores.map((x) => `${x.area.name} ${tierOf(x.score).name} ${x.score}`).join(" · ");
}

// ── 읽기 ──
export async function loadSnapshot(db: D1Database, now = new Date()): Promise<Snapshot> {
  const today = localDay(now);
  // 이번 주·달·분기·년 회고 줄이 없으면 만들어 둬요 (노션 review-sync 가 하던 일).
  // 휴지통에서 30일 지난 것도 이때 영영 지워요.
  await db.batch([
    ...currentPeriods(today).map((p) =>
      db.prepare("INSERT OR IGNORE INTO periods (id, kind, name, start_date, end_date) VALUES (?, ?, ?, ?, ?)").bind(newId(), p.kind, p.name, p.start, p.end),
    ),
    db.prepare("DELETE FROM trash WHERE deleted_at < ?").bind(trashCutoff(today)),
  ]);
  const uploadFrom = seasonRange(prevSeason(seasonOf(today))).start;
  const [areas, folders, tasks, memos, days, periods, uploads, hist, focus, trash] = await db.batch([
    db.prepare("SELECT * FROM areas ORDER BY sort, name"),
    db.prepare("SELECT * FROM folders ORDER BY created_at, name"),
    db.prepare("SELECT * FROM tasks ORDER BY created_at, id"),
    db.prepare("SELECT * FROM memos WHERE done = 0 ORDER BY created_at DESC LIMIT ?").bind(MEMO_LIMIT),
    db.prepare("SELECT * FROM days WHERE date >= ? ORDER BY date").bind(addDays(today, -DAY_REVIEW_DAYS)),
    db.prepare("SELECT * FROM periods WHERE start_date >= ? ORDER BY start_date").bind(addDays(today, -PERIOD_REVIEW_DAYS)),
    db.prepare("SELECT * FROM uploads WHERE date >= ?").bind(uploadFrom),
    db.prepare("SELECT data FROM history ORDER BY date DESC LIMIT ?").bind(HISTORY_KEEP),
    db.prepare("SELECT * FROM focus WHERE date >= ? ORDER BY date").bind(addDays(today, -DAY_REVIEW_DAYS)),
    db.prepare("SELECT id, kind, name, deleted_at, tasks, folders FROM trash ORDER BY deleted_at DESC, rowid DESC"),
  ]);
  const snap: Snapshot = {
    version: 4,
    builtAt: now.toISOString(),
    today,
    areas: (areas.results as Row[]).map(toArea),
    folders: (folders.results as Row[]).map(toFolder),
    tasks: (tasks.results as Row[]).map(toTask),
    memos: (memos.results as Row[]).map(toMemo),
    uploads: (uploads.results as Row[]).map(toUpload),
    periods: (periods.results as Row[]).map(toPeriod),
    days: (days.results as Row[]).map(toDay),
    history: (hist.results as Row[]).map((r) => safeJson<StatPoint | null>(r.data, null)).filter((p): p is StatPoint => !!p).reverse(),
    focus: (focus.results as Row[]).map(toFocus),
    trash: (trash.results as Row[]).map(toTrash),
  };
  // 하루 한 번: 상태별 개수·분야 점수를 남기고, 이번 기간 회고의 티어 기록을 고쳐요.
  if (snap.history[snap.history.length - 1]?.date !== today) {
    const point: StatPoint = { ...statPoint(snap.tasks, today), scores: scoreMap(seasonScores(snap, seasonOf(today))) };
    const line = tierLine(snap, today);
    const cur = currentPeriods(today);
    await db.batch([
      db.prepare("INSERT OR REPLACE INTO history (date, data) VALUES (?, ?)").bind(today, JSON.stringify(point)),
      ...cur.map((p) => db.prepare("UPDATE periods SET tier = ? WHERE kind = ? AND start_date = ?").bind(line, p.kind, p.start)),
    ]);
    snap.history = [...snap.history, point];
    snap.periods = snap.periods.map((p) => (cur.some((c) => c.kind === p.kind && c.start === p.start) ? { ...p, tier: line } : p));
  }
  return snap;
}

export async function getTask(db: D1Database, id: string): Promise<Task | null> {
  const r = await db.prepare("SELECT * FROM tasks WHERE id = ?").bind(id).first<Row>();
  return r ? toTask(r) : null;
}

/** 오늘 매일 회고 줄을 찾고, 없으면 만들어요. */
export async function ensureDay(db: D1Database, date: string): Promise<DayReview> {
  await db.prepare("INSERT OR IGNORE INTO days (date, id) VALUES (?, ?)").bind(date, newId()).run();
  const r = await db.prepare("SELECT * FROM days WHERE date = ?").bind(date).first<Row>();
  return toDay(r!);
}

// ── 쓰기 도우미: 화면 이름 → 표 칸 ──
export const TASK_COLS = {
  name: "name",
  state: "state",
  now: "now",
  deadline: "deadline",
  firstDeadline: "first_deadline",
  completedAt: "completed_at",
  size: "size",
  folderId: "folder_id",
  areaId: "area_id",
  parentId: "parent_id",
} as const;
export type TaskFields = Partial<Record<keyof typeof TASK_COLS, string | number | null>>;

export async function updateRow(db: D1Database, table: "tasks" | "folders" | "days" | "periods" | "memos", key: "id" | "date", keyValue: string, cols: Record<string, unknown>) {
  const names = Object.keys(cols);
  if (!names.length) return;
  const sql = `UPDATE ${table} SET ${names.map((n) => `${n} = ?`).join(", ")} WHERE ${key} = ?`;
  await db
    .prepare(sql)
    .bind(...names.map((n) => cols[n] as any), keyValue)
    .run();
}

export async function insertTask(db: D1Database, t: Task) {
  await db
    .prepare(
      "INSERT INTO tasks (id, name, created_at, state, now, deadline, first_deadline, completed_at, size, folder_id, area_id, parent_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(t.id, t.name, t.createdAt, t.state, t.now ? 1 : 0, t.deadline, t.firstDeadline, t.completedAt, t.size, t.folderId, t.areaId, t.parentId)
    .run();
}

export function taskStmt(db: D1Database, t: Task) {
  return db
    .prepare(
      "INSERT OR REPLACE INTO tasks (id, name, created_at, state, now, deadline, first_deadline, completed_at, size, folder_id, area_id, parent_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(t.id, t.name, t.createdAt, t.state, t.now ? 1 : 0, t.deadline, t.firstDeadline, t.completedAt, t.size, t.folderId, t.areaId, t.parentId);
}

export function folderStmt(db: D1Database, f: Folder, createdAt: string) {
  return db
    .prepare("INSERT OR REPLACE INTO folders (id, name, goal, area_id, parent_id, start_date, end_date, habits, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(f.id, f.name, f.goal, f.areaId, f.parentId, f.start, f.end, f.habits ? 1 : 0, createdAt);
}

export function dayStmt(db: D1Database, d: DayReview) {
  return db
    .prepare("INSERT OR REPLACE INTO days (date, id, keep, problem, try, water, read, longform, english, workout, energy) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(d.date, d.id, d.keep, d.problem, d.try, ...HABIT_KEYS.map((k) => (d.habits[k] ? 1 : 0)), d.energy);
}

export function periodStmt(db: D1Database, p: PeriodReview) {
  return db
    .prepare(
      "INSERT OR REPLACE INTO periods (id, kind, name, start_date, end_date, keep, problem, try, highlight, score, done, tier) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(p.id, p.kind, p.name, p.start, p.end, p.keep, p.problem, p.try, p.highlight, p.score, p.done ? 1 : 0, p.tier);
}
