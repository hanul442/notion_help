import { PERIOD, TIME_ZONE } from "./config.ts";

export type PeriodKind = "year" | "quarter" | "month";
export interface Period {
  kind: PeriodKind;
  key: string; // "2026" | "2026 Q4" | "2026-12"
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

/** 날짜 하나가 속한 년·분기·달, 위에서 아래 순서. */
export function periodsFor(date: string): Period[] {
  return [yearPeriod(date), quarterPeriod(date), monthPeriod(date)];
}

export interface TaskRow {
  id: string;
  completedAt: string | null; // YYYY-MM-DD (서울)
  folderId: string | null;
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
  tasksByMonth: Map<string, Set<string>>; // 달 key -> 태스크 id
  foldersByPeriod: Map<string, Set<string>>; // 년·분기·달 key -> 폴더 id
}

/** 태스크는 달 회고에만, 폴더는 년·분기·달 모두에 잇는 계획을 만들어요. */
export function buildPlan(folders: FolderRow[], tasks: TaskRow[]): Plan {
  const periods = new Map<string, Period>();
  const tasksByMonth = new Map<string, Set<string>>();
  const foldersByPeriod = new Map<string, Set<string>>();
  const add = (m: Map<string, Set<string>>, k: string, v: string) =>
    (m.get(k) ?? m.set(k, new Set()).get(k)!).add(v);

  for (const t of tasks) {
    if (!t.completedAt) continue;
    for (const p of periodsFor(t.completedAt)) periods.set(p.key, p);
    add(tasksByMonth, monthPeriod(t.completedAt).key, t.id);
  }
  for (const [id, date] of completedFolders(folders, tasks)) {
    for (const p of periodsFor(date)) {
      periods.set(p.key, p);
      add(foldersByPeriod, p.key, id);
    }
  }
  return { periods, tasksByMonth, foldersByPeriod };
}

export const normId = (id: string) => id.replace(/-/g, "").toLowerCase();
