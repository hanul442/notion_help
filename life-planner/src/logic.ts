import type { Energy, Folder, HabitLog, Size, Task } from "./types";

/** Local calendar day as YYYY-MM-DD (the user's own clock, not UTC). */
export function dayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseDay(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function daysBetween(a: Date, b: Date): number {
  const ms = parseDay(dayKey(b)).getTime() - parseDay(dayKey(a)).getTime();
  return Math.round(ms / 86400000);
}

/** Monday of the week that holds d. */
export function weekStart(d: Date): Date {
  const x = parseDay(dayKey(d));
  const wd = (x.getDay() + 6) % 7;
  return addDays(x, -wd);
}

export function doneDay(t: Task): string | null {
  return t.done_at ? dayKey(new Date(t.done_at)) : null;
}

const SIZE_WEIGHT: Record<Size, number> = { xs: 0, s: 1, m: 2, l: 3, xl: 4 };
export const SIZE_LABEL: Record<Size, string> = { xs: "아주 작음", s: "작음", m: "보통", l: "큼", xl: "아주 큼" };

export function sizeWeight(s: Size | null): number {
  return s ? SIZE_WEIGHT[s] : 2;
}

/** Order open tasks for the energy of the day: big first, by deadline, or small first. */
export function sortForEnergy(tasks: Task[], energy: Energy): Task[] {
  const due = (t: Task) => (t.due ? parseDay(t.due).getTime() : Number.MAX_SAFE_INTEGER);
  return [...tasks].sort((a, b) => {
    if (energy === "high") return sizeWeight(b.size) - sizeWeight(a.size) || due(a) - due(b);
    if (energy === "low") return sizeWeight(a.size) - sizeWeight(b.size) || due(a) - due(b);
    return due(a) - due(b) || sizeWeight(b.size) - sizeWeight(a.size);
  });
}

/** Ids of a folder and its direct sub-folders. */
export function folderScope(folderId: string, folders: Folder[]): Set<string> {
  const ids = new Set([folderId]);
  for (const f of folders) if (f.parent_id === folderId) ids.add(f.id);
  return ids;
}

export interface Progress {
  total: number;
  done: number;
  pct: number | null;
  expected: number | null;
  /** expected minus actual, in points; positive means behind plan. */
  gap: number | null;
}

export function folderProgress(folder: Folder, folders: Folder[], tasks: Task[], today: Date): Progress {
  const scope = folderScope(folder.id, folders);
  const mine = tasks.filter((t) => t.folder_id && scope.has(t.folder_id));
  const done = mine.filter((t) => t.state === "done").length;
  const pct = mine.length ? Math.round((100 * done) / mine.length) : null;
  let expected: number | null = null;
  if (folder.start_date && folder.end_date) {
    const s = parseDay(folder.start_date);
    const e = parseDay(folder.end_date);
    const span = daysBetween(s, e);
    if (span > 0) expected = Math.max(0, Math.min(100, Math.round((100 * daysBetween(s, today)) / span)));
  }
  const gap = pct !== null && expected !== null ? expected - pct : null;
  return { total: mine.length, done, pct, expected, gap };
}

export function isBehind(p: Progress): boolean {
  return p.gap !== null && p.gap > 5 && (p.expected ?? 0) > 0;
}

/** Consecutive days, ending today or yesterday, with at least one finished task or habit check. */
export function streak(tasks: Task[], logs: HabitLog[], today: Date): number {
  const active = new Set<string>();
  for (const t of tasks) {
    const d = doneDay(t);
    if (d) active.add(d);
  }
  for (const l of logs) active.add(l.day);
  let d = parseDay(dayKey(today));
  if (!active.has(dayKey(d))) d = addDays(d, -1);
  let n = 0;
  while (active.has(dayKey(d))) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/** Share of this week's tasks (due Mon–Sun, or finished this week) that are done. */
export function weekRate(tasks: Task[], today: Date): { done: number; total: number; pct: number } {
  const s = weekStart(today);
  const e = addDays(s, 6);
  const inWeek = (k: string | null) => !!k && parseDay(k) >= s && parseDay(k) <= e;
  const set = tasks.filter((t) => inWeek(t.due) || inWeek(doneDay(t)));
  const done = set.filter((t) => t.state === "done").length;
  return { done, total: set.length, pct: set.length ? Math.round((100 * done) / set.length) : 0 };
}

export function dueLabel(due: string | null, today: Date): string {
  if (!due) return "";
  const n = daysBetween(today, parseDay(due));
  if (n === 0) return "오늘";
  if (n === 1) return "내일";
  if (n < 0) return `${-n}일 지남`;
  if (n < 7) return `${n}일 뒤`;
  const d = parseDay(due);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function shortDate(s: string | null): string {
  if (!s) return "";
  const d = parseDay(s);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function fromNow(target: Date, today: Date): string {
  const n = daysBetween(today, target);
  if (n === 0) return "오늘";
  if (n < 0) return `${-n}일 전`;
  if (n < 14) return `${n}일 뒤`;
  if (n < 70) return `${Math.round(n / 7)}주 뒤`;
  return `${Math.round(n / 30)}달 뒤`;
}

/** Strip Notion-style small caps so names read in plain letters when needed. */
const SMALL_CAPS = "ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ";
export function plainName(s: string): string {
  return [...s].map((ch) => {
    const i = SMALL_CAPS.indexOf(ch);
    return i >= 0 ? "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[i] : ch;
  }).join("");
}
