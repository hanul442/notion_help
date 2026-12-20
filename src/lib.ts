import { PERIOD, TIME_ZONE, WEEK_LOOKBACK_DAYS } from "./config.ts";

export type PeriodKind = "year" | "quarter" | "month" | "week" | "day";
export interface Period {
  kind: PeriodKind;
  key: string; // "2026" | "2026 Q4" | "2026-12" | "2026-W51" | "2026-12-20"
  start: string; // YYYY-MM-DD
  end: string; // YYYY-MM-DD
  label: string; // ᴘᴇʀɪᴏᴅ select 값
  parentKey?: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** 노션 날짜 값(날짜만 또는 시각 포함)을 서울 기준 YYYY-MM-DD로 바꿔요. */
export function toLocalDate(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function monthPeriod(date: string): Period {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  const q = Math.ceil(m / 3);
  return {
    kind: "month",
    key: `${y}-${pad(m)}`,
    start: `${y}-${pad(m)}-01`,
    end: `${y}-${pad(m)}-${pad(lastDay(y, m))}`,
    label: PERIOD.month,
    parentKey: `${y} Q${q}`,
  };
}

export function quarterPeriod(date: string): Period {
  const y = Number(date.slice(0, 4));
  const q = Math.ceil(Number(date.slice(5, 7)) / 3);
  const sm = (q - 1) * 3 + 1;
  const em = sm + 2;
  return {
    kind: "quarter",
    key: `${y} Q${q}`,
    start: `${y}-${pad(sm)}-01`,
    end: `${y}-${pad(em)}-${pad(lastDay(y, em))}`,
    label: PERIOD.quarter,
    parentKey: `${y}`,
  };
}

export function yearPeriod(date: string): Period {
  const y = date.slice(0, 4);
  return { kind: "year", key: y, start: `${y}-01-01`, end: `${y}-12-31`, label: PERIOD.year };
}

const DAY_MS = 86_400_000;
const toUtc = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** 날짜에 n일을 더해요. */
export const addDays = (date: string, n: number) => fromUtc(toUtc(date) + n * DAY_MS);

/**
 * ISO 주(월~일). 주 이름은 그 주 목요일이 속한 해 기준이고(2026-W53),
 * 위 회고는 목요일이 속한 달이에요. 달을 걸친 주도 한 달에만 붙어요.
 */
export function weekPeriod(date: string): Period {
  const ms = toUtc(date);
  const dow = (new Date(ms).getUTCDay() + 6) % 7; // 월=0
  const monday = ms - dow * DAY_MS;
  const thursday = fromUtc(monday + 3 * DAY_MS);
  const isoYear = Number(thursday.slice(0, 4));
  const week = 1 + Math.floor((toUtc(thursday) - Date.UTC(isoYear, 0, 1)) / DAY_MS / 7);
  return {
    kind: "week",
    key: `${isoYear}-W${pad(week)}`,
    start: fromUtc(monday),
    end: fromUtc(monday + 6 * DAY_MS),
    label: PERIOD.week,
    parentKey: monthPeriod(thursday).key,
  };
}

/** 매일 회고 하루. 이름은 날짜(2026-12-20), 위 회고는 그 날이 속한 주예요. */
export function dayPeriod(date: string): Period {
  return { kind: "day", key: date, start: date, end: date, label: PERIOD.day, parentKey: weekPeriod(date).key };
}

/** 날짜 하나가 속한 년·분기·달, 위에서 아래 순서. */
export function periodsFor(date: string): Period[] {
  return [yearPeriod(date), quarterPeriod(date), monthPeriod(date)];
}

/** 주 하나와 그 위 년·분기·달(목요일 기준). */
export function weekChain(date: string): Period[] {
  const w = weekPeriod(date);
  return [...periodsFor(addDays(w.start, 3)), w];
}

/** 회고 페이지의 ᴘᴇʀɪᴏᴅ·ᴅᴀᴛᴇ 시작으로 키를 구해요. 매일 회고나 모르는 값은 null. */
export function keyFromPeriod(label: string | null, start: string | null): string | null {
  if (!label || !start) return null;
  const d = start.slice(0, 10);
  if (label === PERIOD.year) return yearPeriod(d).key;
  if (label === PERIOD.quarter) return quarterPeriod(d).key;
  if (label === PERIOD.month) return monthPeriod(d).key;
  if (label === PERIOD.week) return weekPeriod(d).key;
  return null;
}

export interface TaskRow {
  id: string;
  completedAt: string | null; // YYYY-MM-DD (서울)
  folderId: string | null;
  deadline?: string | null; // YYYY-MM-DD (서울)
}
export interface FolderRow {
  id: string;
  upperId: string | null;
  habits: boolean;
}

/**
 * 끝난 폴더와 끝난 날을 구해요.
 * - 습관 폴더는 끝나지 않는 것으로 봐요.
 * - 폴더는 직접 달린 태스크가 모두 완료이고, 하위 폴더도 모두 끝났을 때 끝나요.
 * - 태스크도 하위 폴더도 없으면 끝난 게 아니에요.
 * - 끝난 날은 그 안에서 가장 늦은 완료일이에요.
 */
export function completedFolders(folders: FolderRow[], tasks: TaskRow[]): Map<string, string> {
  const tasksBy = new Map<string, TaskRow[]>();
  for (const t of tasks) {
    if (!t.folderId) continue;
    (tasksBy.get(t.folderId) ?? tasksBy.set(t.folderId, []).get(t.folderId)!).push(t);
  }
  const childrenBy = new Map<string, string[]>();
  for (const f of folders) {
    if (!f.upperId) continue;
    (childrenBy.get(f.upperId) ?? childrenBy.set(f.upperId, []).get(f.upperId)!).push(f.id);
  }
  const byId = new Map(folders.map((f) => [f.id, f]));
  const memo = new Map<string, string | null>();

  const visit = (id: string, stack: Set<string>): string | null => {
    if (memo.has(id)) return memo.get(id)!;
    if (stack.has(id)) return null; // 순환 연결은 끝나지 않은 것으로
    stack.add(id);
    const f = byId.get(id);
    let result: string | null = null;
    if (f && !f.habits) {
      const own = tasksBy.get(id) ?? [];
      const kids = childrenBy.get(id) ?? [];
      if (own.length + kids.length > 0) {
        const dates: (string | null)[] = [
          ...own.map((t) => t.completedAt),
          ...kids.map((k) => visit(k, stack)),
        ];
        if (dates.every((d) => d !== null)) result = (dates as string[]).sort().at(-1)!;
      }
    }
    stack.delete(id);
    memo.set(id, result);
    return result;
  };

  const done = new Map<string, string>();
  for (const f of folders) {
    const d = visit(f.id, new Set());
    if (d) done.set(f.id, d);
  }
  return done;
}

export interface Plan {
  periods: Map<string, Period>; // 있어야 하는 회고 페이지
  tasksByMonth: Map<string, Set<string>>; // 달 key -> 완료 태스크 id
  tasksByWeek: Map<string, Set<string>>; // 주 key -> 완료 태스크 id
  plannedBy: Map<string, Set<string>>; // 달·주 key -> 그 기간에 마감이던 태스크 id
  foldersByPeriod: Map<string, Set<string>>; // 년·분기·달 key -> 폴더 id
}

/**
 * 회고 연결 계획.
 * - 완료 태스크: 달 회고 + 주 회고(ᴛᴀꜱᴋꜱ)
 * - 마감 태스크: 달·주 회고(ᴘʟᴀɴɴᴇᴅ) → 실행률 수식이 씀
 * - 끝난 폴더: 년·분기·달 회고(ꜰᴏʟᴅᴇʀ)
 * - 주 회고는 이번 주는 늘, 지난 주는 WEEK_LOOKBACK_DAYS 안만 만들어요. 미래 기간은 만들지 않아요.
 */
export function buildPlan(folders: FolderRow[], tasks: TaskRow[], today?: string): Plan {
  const periods = new Map<string, Period>();
  const tasksByMonth = new Map<string, Set<string>>();
  const tasksByWeek = new Map<string, Set<string>>();
  const plannedBy = new Map<string, Set<string>>();
  const foldersByPeriod = new Map<string, Set<string>>();
  const add = (m: Map<string, Set<string>>, k: string, v: string) =>
    (m.get(k) ?? m.set(k, new Set()).get(k)!).add(v);
  const put = (ps: Period[]) => ps.forEach((p) => periods.set(p.key, p));

  const from = today ? addDays(today, -WEEK_LOOKBACK_DAYS) : null;
  const weekOk = (w: Period) => !!today && w.end >= from! && w.start <= today;
  if (today) put(weekChain(today));

  for (const t of tasks) {
    if (t.completedAt) {
      put(periodsFor(t.completedAt));
      add(tasksByMonth, monthPeriod(t.completedAt).key, t.id);
      const w = weekPeriod(t.completedAt);
      if (weekOk(w)) {
        put(weekChain(t.completedAt));
        add(tasksByWeek, w.key, t.id);
      }
    }
    if (t.deadline && today) {
      const m = monthPeriod(t.deadline);
      if (m.start <= today && m.end >= from!) {
        put(periodsFor(t.deadline));
        add(plannedBy, m.key, t.id);
      }
      const w = weekPeriod(t.deadline);
      if (weekOk(w)) {
        put(weekChain(t.deadline));
        add(plannedBy, w.key, t.id);
      }
    }
  }
  for (const [id, date] of completedFolders(folders, tasks)) {
    for (const p of periodsFor(date)) {
      periods.set(p.key, p);
      add(foldersByPeriod, p.key, id);
    }
  }
  return { periods, tasksByMonth, tasksByWeek, plannedBy, foldersByPeriod };
}

export interface DayRow {
  id: string;
  date: string | null; // YYYY-MM-DD
  hasUpper: boolean;
}

/** ᴜᴘᴘᴇʀ ʀᴇᴠɪᴇᴡ 가 빈 매일 회고를 그 주 회고에 붙일 목록. 이미 걸린 건 건드리지 않아요. */
export function dayLinks(days: DayRow[]): { id: string; weekKey: string }[] {
  return days
    .filter((d) => d.date && !d.hasUpper)
    .map((d) => ({ id: d.id, weekKey: weekPeriod(d.date!).key }));
}

export const normId = (id: string) => id.replace(/-/g, "").toLowerCase();
