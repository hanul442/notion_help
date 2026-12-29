// 화면에 보이는 숫자와 그래프는 모두 여기서 계산해요. 노션 수식 대신 이 함수들이 기준이에요.
import { addDays, dayNumber, monthKey, range, weekStart, weekday } from "./dates";
import { HABIT_KEYS, MIN_HABITS, SIZE_ORDER, type Energy, type Area, type DayReview, type Folder, type HabitKey, type Size, type StatPoint, type State, type Task } from "./types";

// ── 상태 ─────────────────────────────────────────────
export function stateOf(t: Task): State {
  if (t.completedAt || t.state === "완료") return "완료";
  return t.state ?? "할 일";
}
export const isDone = (t: Task) => stateOf(t) === "완료";
export const isCancelled = (t: Task) => stateOf(t) === "취소";
export const isOpen = (t: Task) => !isDone(t) && !isCancelled(t);
export const isOverdue = (t: Task, today: string) => isOpen(t) && !!t.deadline && t.deadline < today;
/** 처음 잡은 마감보다 뒤로 밀린 일 */
export const isPostponed = (t: Task) => !!t.firstDeadline && !!t.deadline && t.deadline > t.firstDeadline;
/** 마감 지나서 끝낸 일 */
export const isLateDone = (t: Task) => !!t.completedAt && !!(t.firstDeadline ?? t.deadline) && t.completedAt > (t.firstDeadline ?? t.deadline)!;
/** 에너지: S5·S8 큰 작업, S1·S2 잔잔바리 */
export const energyOf = (t: Task): "big" | "small" | "mid" => (t.size === "l" || t.size === "xl" ? "big" : t.size === "xs" || t.size === "s" ? "small" : "mid");

const doneOn = (tasks: Task[], day: string) => tasks.filter((t) => t.completedAt === day).length;

// ── 홈 ───────────────────────────────────────────────
export const habitCount = (d: DayReview | undefined) => (d ? HABIT_KEYS.filter((k) => d.habits[k]).length : 0);

/** 저전력 날이면 최소 습관만, 아니면 5개 중 min개 이상 */
export const isLowDay = (d: DayReview | undefined) => d?.energy === "저전력";
export function dayKept(d: DayReview | undefined, min = 3): boolean {
  if (!d) return false;
  if (isLowDay(d)) return MIN_HABITS.every((k) => d.habits[k]);
  return habitCount(d) >= min;
}
/** 이 습관이 그날 "쉼"인지 (저전력 날의 최소 습관이 아닌 것) */
export const isRest = (d: DayReview | undefined, key: HabitKey) => isLowDay(d) && !MIN_HABITS.includes(key) && !d!.habits[key];

/** 5개 중 3개 이상(저전력 날은 최소 습관) 지킨 날이 며칠째 이어지는지. 오늘 아직 못 했으면 어제부터 세요. */
export function habitStreak(days: DayReview[], today: string, min = 3): number {
  const by = new Map(days.map((d) => [d.date, d]));
  let d = dayKept(by.get(today), min) ? today : addDays(today, -1);
  let n = 0;
  while (dayKept(by.get(d), min)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export function habitStreakOne(days: DayReview[], key: HabitKey, today: string): number {
  const by = new Map(days.map((d) => [d.date, d]));
  // 오늘 아직 안 했으면 어제부터 세요. 저전력 날의 "쉼"은 세지도 끊지도 않아요.
  let d = by.get(today)?.habits[key] ? today : addDays(today, -1);
  let n = 0;
  for (let guard = 0; guard < 400; guard++) {
    const r = by.get(d);
    if (r?.habits[key]) n++;
    else if (!isRest(r, key)) break;
    d = addDays(d, -1);
  }
  return n;
}

/** 오늘 끝낸 일로 진행 중인 프로젝트 전체 진행률이 몇 %p 올랐는지 */
export function progressDeltaToday(folders: Folder[], tasks: Task[], today: string): number {
  const projectIds = new Set(folders.filter((f) => !f.habits).map((f) => f.id));
  const inProjects = tasks.filter((t) => t.folderId && projectIds.has(t.folderId) && !isCancelled(t));
  const activeFolders = new Set(inProjects.filter((t) => isOpen(t) || t.completedAt === today).map((t) => t.folderId));
  const pool = inProjects.filter((t) => activeFolders.has(t.folderId));
  if (pool.length === 0) return 0;
  return (pool.filter((t) => t.completedAt === today).length / pool.length) * 100;
}

export interface NowItem {
  task: Task;
  suggested: boolean;
}
/** 저전력 날에 남기는 작은 일: S1·S2 */
export const isSmall = (t: Task) => t.size === "xs" || t.size === "s";

/** 지금 할 것 3개: NOW 체크한 일 먼저, 모자라면 기한초과·마감 가까운 일을 추천으로 채워요.
 * 저전력이면 작은 일만, 풀이면 같은 마감 안에서 큰 일을 먼저 보여 줘요. */
export function nowList(tasks: Task[], today: string, n = 3, energy: Energy | null = null): NowItem[] {
  const big = (t: Task) => (energy === "풀" ? (energyOf(t) === "big" ? 0 : 1) : 0);
  const byDeadline = (a: Task, b: Task) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999") || big(a) - big(b);
  const fits = (t: Task) => energy !== "저전력" || isSmall(t);
  tasks = tasks.filter(fits);
  const picked = tasks.filter((t) => isOpen(t) && t.now && stateOf(t) !== "보관함").sort(byDeadline);
  const out: NowItem[] = picked.slice(0, n).map((task) => ({ task, suggested: false }));
  if (out.length < n) {
    const soon = tasks
      .filter((t) => isOpen(t) && !t.now && stateOf(t) !== "보관함" && t.deadline && t.deadline <= addDays(today, 3))
      .sort(byDeadline);
    for (const task of soon) {
      if (out.length >= n) break;
      out.push({ task, suggested: true });
    }
  }
  return out;
}

/** 저전력 날에 뒤로 미뤄 둔 큰 일 (지금 할 것에 넣었던 것) */
export const hiddenBig = (tasks: Task[]) => tasks.filter((t) => isOpen(t) && t.now && !isSmall(t)).length;

/** 기간 안의 날마다 에너지와 끝낸 일 수 (주간 회고 그래프) */
export function energyDays(days: DayReview[], tasks: Task[], start: string, end: string): { day: string; energy: Energy | null; done: number }[] {
  const by = new Map(days.map((d) => [d.date, d]));
  return range(start, end).map((day) => ({ day, energy: by.get(day)?.energy ?? null, done: tasks.filter((t) => t.completedAt === day).length }));
}

/** 이번 주 월~일 끝낸 일 수 */
export function weekBars(tasks: Task[], today: string): { day: string; count: number }[] {
  const start = weekStart(today);
  return range(start, addDays(start, 6)).map((day) => ({ day, count: day > today ? 0 : doneOn(tasks, day) }));
}

// ── 프로젝트 ─────────────────────────────────────────
export interface Progress {
  folderId: string;
  done: number;
  total: number;
  pct: number | null;
  planned: number | null;
  behind: boolean;
  late: boolean;
  nextUp: string | null;
}

export function subtreeIds(folders: Folder[], id: string): string[] {
  const children = new Map<string, string[]>();
  for (const f of folders) if (f.parentId) children.set(f.parentId, [...(children.get(f.parentId) ?? []), f.id]);
  const out: string[] = [];
  const seen = new Set<string>();
  const walk = (x: string) => {
    if (seen.has(x)) return;
    seen.add(x);
    out.push(x);
    (children.get(x) ?? []).forEach(walk);
  };
  walk(id);
  return out;
}

export const tasksIn = (folders: Folder[], tasks: Task[], id: string) => {
  const ids = new Set(subtreeIds(folders, id));
  return tasks.filter((t) => t.folderId && ids.has(t.folderId));
};

export function plannedRatio(f: Folder, today: string): number | null {
  if (!f.start || !f.end) return null;
  const s = dayNumber(f.start.slice(0, 10));
  const e = dayNumber(f.end.slice(0, 10));
  const t = dayNumber(today);
  if (e <= s) return t >= e ? 1 : 0;
  return Math.min(1, Math.max(0, (t - s) / (e - s)));
}

export function computeProgress(folders: Folder[], tasks: Task[], today: string): Progress[] {
  return folders.map((f) => {
    const all = tasksIn(folders, tasks, f.id).filter((t) => !isCancelled(t));
    const done = all.filter(isDone).length;
    const total = all.length;
    const pct = total ? done / total : null;
    const planned = plannedRatio(f, today);
    const open = all.filter(isOpen);
    const next = [...open].sort((a, b) => (a.now !== b.now ? (a.now ? -1 : 1) : (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999")))[0];
    return {
      folderId: f.id,
      done,
      total,
      pct,
      planned,
      behind: pct !== null && planned !== null && pct + 1e-9 < planned,
      late: open.some((t) => isOverdue(t, today)),
      nextUp: next?.id ?? null,
    };
  });
}

/** 프로젝트 카드에 올릴 폴더: 습관 폴더가 아니고 할 일이 있는 맨 위 폴더 */
export function projectFolders(folders: Folder[], tasks: Task[]): Folder[] {
  return folders.filter((f) => !f.habits && !f.parentId && tasksIn(folders, tasks, f.id).length > 0);
}

/** 끝난 프로젝트: 마감일이 지났고 안의 할 일을 다 끝낸 폴더와 그 하위 폴더 (2026-12-29 한서님: 자동으로 가리기).
 * 지우는 게 아니라 화면에서만 접어 둬요. */
export function finishedFolderIds(folders: Folder[], tasks: Task[], today: string): Set<string> {
  const prog = new Map(computeProgress(folders, tasks, today).map((p) => [p.folderId, p]));
  const out = new Set<string>();
  for (const f of folders) {
    if (f.habits || !f.end || f.end.slice(0, 10) >= today || prog.get(f.id)?.pct !== 1) continue;
    for (const id of subtreeIds(folders, f.id)) out.add(id);
  }
  return out;
}

/** 계획 대비 그래프: 날마다 끝낸 누적과, 기간에 맞춰 고르게 갔다면의 선 */
export function burnUp(f: Folder, all: Task[], today: string): { day: string; done: number; plan: number | null }[] {
  const tasks = all.filter((t) => !isCancelled(t));
  if (tasks.length === 0) return [];
  const firstTask = tasks.map((t) => t.createdAt).sort()[0];
  const start = (f.start?.slice(0, 10) ?? firstTask) < firstTask ? f.start!.slice(0, 10) : firstTask;
  const end = today;
  const days = range(start, end);
  const step = Math.max(1, Math.ceil(days.length / 60));
  const total = tasks.length;
  return days
    .filter((_, i) => i % step === 0 || i === days.length - 1)
    .map((day) => {
      const done = tasks.filter((t) => t.completedAt && t.completedAt <= day).length;
      const r = plannedRatio(f, day);
      return { day, done, plan: r === null ? null : r * total };
    });
}

// ── 습관 ─────────────────────────────────────────────
export function habitWeekGrid(days: DayReview[], today: string): { day: string; habits: Record<HabitKey, boolean> }[] {
  const by = new Map(days.map((d) => [d.date, d]));
  return range(addDays(today, -6), today).map((day) => ({
    day,
    habits: Object.fromEntries(HABIT_KEYS.map((k) => [k, !!by.get(day)?.habits[k]])) as Record<HabitKey, boolean>,
  }));
}

/** 1년 달력: 날마다 습관 몇 개 했는지 (0~5) */
export function habitYear(days: DayReview[], today: string): { day: string; value: number }[] {
  const by = new Map(days.map((d) => [d.date, d]));
  return range(addDays(today, -364), today).map((day) => ({ day, value: habitCount(by.get(day)) }));
}

/** 주별 습관 달성률 % (이번 주는 오늘까지만) */
export function habitWeeklyRate(days: DayReview[], today: string, weeks = 12): { week: string; pct: number }[] {
  const by = new Map(days.map((d) => [d.date, d]));
  const out: { week: string; pct: number }[] = [];
  const thisWeek = weekStart(today);
  for (let i = weeks - 1; i >= 0; i--) {
    const ws = addDays(thisWeek, -7 * i);
    const ds = range(ws, addDays(ws, 6)).filter((d) => d <= today);
    const got = ds.reduce((s, d) => s + habitCount(by.get(d)), 0);
    out.push({ week: ws, pct: ds.length ? (got / (ds.length * HABIT_KEYS.length)) * 100 : 0 });
  }
  return out;
}

/** 요일별 달성률 % (최근 12주) */
export function habitWeekdayRate(days: DayReview[], today: string): number[] {
  const by = new Map(days.map((d) => [d.date, d]));
  const sums = Array(7).fill(0);
  const counts = Array(7).fill(0);
  for (const d of range(addDays(today, -83), today)) {
    sums[weekday(d)] += habitCount(by.get(d));
    counts[weekday(d)] += HABIT_KEYS.length;
  }
  return sums.map((s, i) => (counts[i] ? (s / counts[i]) * 100 : 0));
}

// ── 성과 ─────────────────────────────────────────────
export interface MonthSummary {
  assigned: number;
  done: number;
  postponed: number;
  late: number;
}
/** 이번 달 배정·완료·연기. 배정 = 이 달에 마감이 있었거나 이 달에 끝낸 일 */
export function monthSummary(tasks: Task[], month: string): MonthSummary {
  const live = tasks.filter((t) => !isCancelled(t));
  const inMonth = (d: string | null) => !!d && monthKey(d) === month;
  const assigned = live.filter((t) => inMonth(t.firstDeadline ?? t.deadline) || inMonth(t.deadline) || inMonth(t.completedAt));
  return {
    assigned: assigned.length,
    done: live.filter((t) => inMonth(t.completedAt)).length,
    postponed: live.filter((t) => isPostponed(t) && inMonth(t.firstDeadline)).length,
    late: live.filter((t) => inMonth(t.completedAt) && isLateDone(t)).length,
  };
}

/** 오늘 상태별 개수 (크론이 하루 한 번 쌓아요) */
export function statPoint(tasks: Task[], today: string): StatPoint {
  const count = (s: State) => tasks.filter((t) => stateOf(t) === s && !isOverdue(t, today)).length;
  return {
    date: today,
    inbox: count("보관함"),
    todo: count("할 일"),
    doing: count("진행 중"),
    blocked: count("막힘"),
    overdue: tasks.filter((t) => isOverdue(t, today)).length,
    done: tasks.filter((t) => t.completedAt && t.completedAt <= today).length,
  };
}

export function appendHistory(history: StatPoint[], p: StatPoint, keep = 400): StatPoint[] {
  const rest = history.filter((h) => h.date !== p.date);
  return [...rest, p].sort((a, b) => a.date.localeCompare(b.date)).slice(-keep);
}

/** 주별 끝낸 일 크기 (S1~S8, 크기 없음) */
export function sizeWeekly(tasks: Task[], today: string, weeks = 8): { week: string; counts: Record<Size | "none", number> }[] {
  const thisWeek = weekStart(today);
  const out = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const ws = addDays(thisWeek, -7 * i);
    const we = addDays(ws, 6);
    const counts = { none: 0, xs: 0, s: 0, m: 0, l: 0, xl: 0 } as Record<Size | "none", number>;
    for (const t of tasks) if (t.completedAt && t.completedAt >= ws && t.completedAt <= we) counts[t.size ?? "none"]++;
    out.push({ week: ws, counts });
  }
  return out;
}
export const SIZE_STACK: (Size | "none")[] = ["none", ...SIZE_ORDER];

/** 1년 잔디: 날마다 끝낸 일 수 */
export function doneYear(tasks: Task[], today: string): { day: string; value: number }[] {
  const by = new Map<string, number>();
  for (const t of tasks) if (t.completedAt) by.set(t.completedAt, (by.get(t.completedAt) ?? 0) + 1);
  return range(addDays(today, -364), today).map((day) => ({ day, value: by.get(day) ?? 0 }));
}

/** 분야별 이번 달 끝낸 일 */
export function areaMonth(areas: Area[], folders: Folder[], tasks: Task[], month: string): { area: Area; done: number; open: number }[] {
  const folderArea = new Map(folders.map((f) => [f.id, f.areaId]));
  const areaOf = (t: Task) => t.areaId ?? (t.folderId ? folderArea.get(t.folderId) ?? null : null);
  return areas
    .map((area) => {
      const mine = tasks.filter((t) => areaOf(t) === area.id);
      return {
        area,
        done: mine.filter((t) => t.completedAt && monthKey(t.completedAt) === month).length,
        open: mine.filter(isOpen).length,
      };
    })
    .sort((a, b) => b.done - a.done);
}

/** 주별 마감 지킨 비율: 그 주에 처음 마감이 있던 일 중 마감 안에 끝낸 비율 */
export function deadlineKeepWeekly(tasks: Task[], today: string, weeks = 8): { week: string; pct: number | null; due: number }[] {
  const thisWeek = weekStart(today);
  const out = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const ws = addDays(thisWeek, -7 * i);
    const we = addDays(ws, 6);
    const due = tasks.filter((t) => {
      const d = t.firstDeadline ?? t.deadline;
      return !isCancelled(t) && d && d >= ws && d <= we && d < today;
    });
    const kept = due.filter((t) => t.completedAt && t.completedAt <= (t.firstDeadline ?? t.deadline)!).length;
    out.push({ week: ws, pct: due.length ? (kept / due.length) * 100 : null, due: due.length });
  }
  return out;
}
