import { DS, HABITS, P, PERIOD_DAY, SIZE, type HabitKey } from "./schema";
import { checkbox, dateStart, relationIds, select, text, title } from "./props";
import { dayNumber, localDay } from "./dates";
import type { Notion } from "./notion";

// 화면이 받는 데이터 모양. 화면 구성은 인터뷰 뒤에 정하니, 지금은 노션 구조를 평범하게 옮긴 정도예요.
export interface Area {
  id: string;
  name: string;
}
export interface Folder {
  id: string;
  name: string;
  goal: string;
  areaId: string | null;
  parentId: string | null;
  start: string | null;
  end: string | null;
  habits: boolean;
}
export interface Task {
  id: string;
  name: string;
  now: boolean;
  deadline: string | null;
  completedAt: string | null;
  size: "xs" | "s" | "m" | "l" | "xl" | null;
  folderId: string | null;
  areaId: string | null;
  parentId: string | null;
}
export interface DayReview {
  id: string;
  date: string;
  keep: string;
  problem: string;
  try: string;
  habits: Record<HabitKey, boolean>;
}
export interface Progress {
  folderId: string;
  done: number;
  total: number;
  pct: number | null; // 할 일이 없으면 null
  planned: number | null; // 기간 중 지금쯤 와 있어야 할 비율
  behind: boolean;
  late: boolean; // 마감 지난 안 끝난 일이 있음
  nextUp: string | null; // 다음 할 일 id
}
export interface Snapshot {
  version: 1;
  builtAt: string;
  today: string;
  areas: Area[];
  folders: Folder[];
  tasks: Task[];
  today_review: DayReview | null;
  progress: Progress[];
}

const first = (ids: string[]) => ids[0] ?? null;

export const toArea = (r: any): Area => ({ id: r.id, name: title(r.properties[P.area.name]) });

export const toFolder = (r: any): Folder => {
  const pr = r.properties;
  return {
    id: r.id,
    name: title(pr[P.folder.name]),
    goal: text(pr[P.folder.goal]),
    areaId: first(relationIds(pr[P.folder.area])),
    parentId: first(relationIds(pr[P.folder.upper])),
    start: dateStart(pr[P.folder.start]),
    end: dateStart(pr[P.folder.end]),
    habits: checkbox(pr[P.folder.habits]),
  };
};

export const toTask = (r: any): Task => {
  const pr = r.properties;
  const size = select(pr[P.tasks.size]);
  const done = dateStart(pr[P.tasks.completedAt]);
  return {
    id: r.id,
    name: title(pr[P.tasks.name]),
    now: checkbox(pr[P.tasks.now]),
    deadline: (() => {
      const d = dateStart(pr[P.tasks.deadline]);
      return d ? localDay(d) : null;
    })(),
    completedAt: done ? localDay(done) : null,
    size: size ? (SIZE[size] ?? null) : null,
    folderId: first(relationIds(pr[P.tasks.folder])),
    areaId: first(relationIds(pr[P.tasks.area])),
    parentId: first(relationIds(pr[P.tasks.upper])),
  };
};

export const toDayReview = (r: any): DayReview => {
  const pr = r.properties;
  const habits = Object.fromEntries(Object.entries(HABITS).map(([k, prop]) => [k, checkbox(pr[prop])])) as Record<HabitKey, boolean>;
  return {
    id: r.id,
    date: localDay(dateStart(pr[P.review.date]) ?? r.created_time),
    keep: text(pr[P.review.keep]),
    problem: text(pr[P.review.problem]),
    try: text(pr[P.review.try]),
    habits,
  };
};

/**
 * 폴더 진행률: 그 폴더와 하위 폴더 할 일 전체 중 끝낸 비율.
 * 노션 ᴘʀᴏɢʀᴇꜱꜱ 수식은 관계가 많으면 API 값이 부정확할 수 있어서 여기서 직접 세요.
 */
export function computeProgress(folders: Folder[], tasks: Task[], today: string): Progress[] {
  const children = new Map<string, string[]>();
  for (const f of folders) if (f.parentId) children.set(f.parentId, [...(children.get(f.parentId) ?? []), f.id]);
  const byFolder = new Map<string, Task[]>();
  for (const t of tasks) if (t.folderId) byFolder.set(t.folderId, [...(byFolder.get(t.folderId) ?? []), t]);

  const subtree = (id: string, seen = new Set<string>()): string[] => {
    if (seen.has(id)) return [];
    seen.add(id);
    return [id, ...(children.get(id) ?? []).flatMap((c) => subtree(c, seen))];
  };
  const tnum = dayNumber(today);

  return folders.map((f) => {
    const all = subtree(f.id).flatMap((id) => byFolder.get(id) ?? []);
    const done = all.filter((t) => t.completedAt).length;
    const total = all.length;
    const pct = total ? done / total : null;
    let planned: number | null = null;
    if (f.start && f.end) {
      const s = dayNumber(localDay(f.start));
      const e = dayNumber(localDay(f.end));
      planned = e <= s ? (tnum >= e ? 1 : 0) : Math.min(1, Math.max(0, (tnum - s) / (e - s)));
    }
    const open = all.filter((t) => !t.completedAt);
    const late = open.some((t) => t.deadline !== null && t.deadline < today);
    const next = [...open].sort((a, b) => {
      if (a.now !== b.now) return a.now ? -1 : 1;
      return (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999");
    })[0];
    return {
      folderId: f.id,
      done,
      total,
      pct,
      planned,
      behind: pct !== null && planned !== null && pct + 1e-9 < planned,
      late,
      nextUp: next?.id ?? null,
    };
  });
}

/** 노션 DB 네 개를 한 번에 읽어 화면용 묶음 하나로 만들어요. 순서대로 읽어서 초당 3번을 넘지 않아요. */
export async function buildSnapshot(notion: Notion, now = new Date()): Promise<Snapshot> {
  const today = localDay(now);
  const areas = (await notion.queryAll(DS.area)).map(toArea);
  const folders = (await notion.queryAll(DS.folder)).map(toFolder);
  const tasks = (await notion.queryAll(DS.tasks)).map(toTask);
  const reviews = await notion.queryAll(DS.review, {
    filter: {
      and: [
        { property: P.review.period, select: { equals: PERIOD_DAY } },
        { property: P.review.date, date: { equals: today } },
      ],
    },
  });
  return {
    version: 1,
    builtAt: now.toISOString(),
    today,
    areas,
    folders,
    tasks,
    today_review: reviews[0] ? toDayReview(reviews[0]) : null,
    progress: computeProgress(folders, tasks, today),
  };
}

export function withProgress(s: Snapshot): Snapshot {
  return { ...s, progress: computeProgress(s.folders, s.tasks, s.today) };
}

