import { DAY_REVIEW_DAYS, DS, HABITS, MEMO_LIMIT, P, PERIOD_DAY, PERIOD_KIND, PERIOD_REVIEW_DAYS, SIZE, UPLOAD_DONE } from "./schema";
import { prevSeason, seasonOf, seasonRange } from "../shared/tier";
import { checkbox, dateStart, relationIds, select, text, title } from "./props";
import { addDays, localDay } from "../shared/dates";
import { ENERGIES, STATES, type Area, type DayReview, type Folder, type HabitKey, type Memo, type PeriodReview, type Snapshot, type Upload, type StatPoint, type State, type Task } from "../shared/types";
import type { Notion } from "./notion";

export type { Snapshot };

const first = (ids: string[]) => ids[0] ?? null;
const day = (v: string | null) => (v ? localDay(v) : null);

export const toArea = (r: any): Area => ({ id: r.id, name: title(r.properties[P.area.name]) });

export const toFolder = (r: any): Folder => {
  const pr = r.properties;
  return {
    id: r.id,
    name: title(pr[P.folder.name]),
    goal: text(pr[P.folder.goal]),
    areaId: first(relationIds(pr[P.folder.area])),
    parentId: first(relationIds(pr[P.folder.upper])),
    start: day(dateStart(pr[P.folder.start])),
    end: day(dateStart(pr[P.folder.end])),
    habits: checkbox(pr[P.folder.habits]),
  };
};

export const toTask = (r: any): Task => {
  const pr = r.properties;
  const size = select(pr[P.tasks.size]);
  const state = select(pr[P.tasks.state]);
  return {
    id: r.id,
    name: title(pr[P.tasks.name]),
    createdAt: localDay(r.created_time ?? new Date().toISOString()),
    state: state && (STATES as string[]).includes(state) ? (state as State) : null,
    now: checkbox(pr[P.tasks.now]),
    deadline: day(dateStart(pr[P.tasks.deadline])),
    firstDeadline: day(dateStart(pr[P.tasks.firstDeadline])),
    completedAt: day(dateStart(pr[P.tasks.completedAt])),
    size: size ? (SIZE[size] ?? null) : null,
    folderId: first(relationIds(pr[P.tasks.folder])),
    areaId: first(relationIds(pr[P.tasks.area])),
    parentId: first(relationIds(pr[P.tasks.upper])),
  };
};

export const toMemo = (r: any): Memo => {
  const pr = r.properties;
  return {
    id: r.id,
    name: title(pr[P.memo.name]),
    type: select(pr[P.memo.type]),
    createdAt: localDay(r.created_time ?? new Date().toISOString()),
    folderId: first(relationIds(pr[P.memo.folder])),
  };
};

export const toUpload = (r: any): Upload => ({
  id: r.id,
  date: day(dateStart(r.properties[P.content.upload])) ?? "",
  areaIds: relationIds(r.properties[P.content.area]),
});

const num = (p: any): number | null => (p?.type === "number" ? (p.number ?? null) : null);

export const toPeriodReview = (r: any): PeriodReview | null => {
  const pr = r.properties;
  const kind = PERIOD_KIND[select(pr[P.review.period]) as keyof typeof PERIOD_KIND];
  const start = day(dateStart(pr[P.review.date]));
  if (!kind || !start) return null;
  const end = pr[P.review.date]?.date?.end ? localDay(pr[P.review.date].date.end) : start;
  return {
    id: r.id,
    kind,
    name: title(pr[P.review.name]),
    start,
    end,
    keep: text(pr[P.review.keep]),
    problem: text(pr[P.review.problem]),
    try: text(pr[P.review.try]),
    highlight: text(pr[P.review.highlight]),
    score: num(pr[P.review.score]),
    done: checkbox(pr[P.review.done]),
    tier: text(pr[P.review.tier]),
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
    energy: (ENERGIES as string[]).includes(select(pr[P.review.energy]) ?? "") ? (select(pr[P.review.energy]) as DayReview["energy"]) : null,
  };
};

/** 노션 DB를 차례로 읽어 화면용 묶음 하나로 만들어요. 순서대로 읽어서 초당 3번을 넘지 않아요. */
export async function buildSnapshot(notion: Notion, history: StatPoint[] = [], now = new Date()): Promise<Snapshot> {
  const today = localDay(now);
  const areas = (await notion.queryAll(DS.area)).map(toArea);
  const folders = (await notion.queryAll(DS.folder)).map(toFolder);
  const tasks = (await notion.queryAll(DS.tasks)).map(toTask);
  const days = (
    await notion.queryAll(DS.review, {
      filter: {
        and: [
          { property: P.review.period, select: { equals: PERIOD_DAY } },
          { property: P.review.date, date: { on_or_after: addDays(today, -DAY_REVIEW_DAYS) } },
        ],
      },
    })
  )
    .map(toDayReview)
    .sort((a, b) => a.date.localeCompare(b.date));
  const memoRes: any = await notion.request("POST", `/data_sources/${DS.memo}/query`, {
    filter: { property: P.memo.done, checkbox: { equals: false } },
    sorts: [{ timestamp: "created_time", direction: "descending" }],
    page_size: MEMO_LIMIT,
  });
  const memos = (memoRes.results ?? []).map(toMemo);
  // 티어 점수용: 지난 시즌 첫날부터 업로드 끝낸 콘텐츠만
  // ᴄᴏɴᴛᴇɴᴛ DB가 노션 통합에 연결 안 돼 있어도 나머지 화면은 돌아가게 빈 목록으로 둬요.
  const contentRows = await notion
    .queryAll(DS.content, {
      filter: {
        and: [
          { property: P.content.stage, status: { equals: UPLOAD_DONE } },
          { property: P.content.upload, date: { on_or_after: seasonRange(prevSeason(seasonOf(today))).start } },
        ],
      },
    })
    .catch(() => [] as any[]);
  const uploads = contentRows.map(toUpload).filter((u) => u.date);
  const periods = (
    await notion.queryAll(DS.review, {
      filter: {
        and: [
          { property: P.review.period, select: { does_not_equal: PERIOD_DAY } },
          { property: P.review.date, date: { on_or_after: addDays(today, -PERIOD_REVIEW_DAYS) } },
        ],
      },
    })
  )
    .map(toPeriodReview)
    .filter((p): p is PeriodReview => !!p)
    .sort((a, b) => a.start.localeCompare(b.start));
  return { version: 4, builtAt: now.toISOString(), today, areas, folders, tasks, memos, uploads, periods, days, history };
}

export const todayReview = (s: Snapshot): DayReview | null => s.days.find((d) => d.date === s.today) ?? null;
