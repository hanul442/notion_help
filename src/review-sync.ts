/**
 * 완료된 ᴛᴀꜱᴋꜱ·ꜰᴏʟᴅᴇʀ를 ʀᴇᴠɪᴇᴡ DB의 년·분기·달·주 페이지에 연결해요.
 * 이번 주 회고 페이지를 만들고, 마감 태스크(ᴘʟᴀɴɴᴇᴅ)를 달·주에 걸어 실행률을 보이게 하고,
 * 오늘 매일 회고 페이지를 만들고(이미 있으면 그대로), 매일 회고를 그 주 회고 아래에 붙여요.
 *
 * 환경 변수
 *   NOTION_TOKEN  노션 내부 통합 토큰 (ᴅᴀᴛᴀʙᴀꜱᴇ 페이지에 연결돼 있어야 해요)
 *   DRY_RUN=1     노션을 바꾸지 않고 할 일만 출력
 *   SYNC_MODE     add(기본): 없는 연결만 추가 / exact: 계획에 없는 연결은 뺌
 *   TIER_SNAPSHOT=1  지금 진행 중인 주·달·분기·년 회고의 ᴛɪᴇʀ 칸에 분야별 티어를 적음
 *                    (매일 23:50 실행에서 켜요. 기간이 끝나면 마지막 기록이 남아요)
 */
import { Client, isFullPage, iteratePaginatedAPI } from "@notionhq/client";
import type { PageObjectResponse } from "@notionhq/client";
import { DS, P, PERIOD, TEMPLATE, TIME_ZONE } from "./config.ts";
import { baselineFor, seasonOf, tierSegments, type AreaScore } from "./tier.ts";
import {
  addDays,
  buildPlan,
  dayLinks,
  dayPeriod,
  keyFromPeriod,
  monthPeriod,
  normId,
  quarterPeriod,
  toLocalDate,
  type FolderRow,
  type Period,
  type TaskRow,
  weekPeriod,
  yearPeriod,
} from "./lib.ts";

const token = process.env.NOTION_TOKEN;
if (!token) throw new Error("NOTION_TOKEN 이 없어요");
const DRY = process.env.DRY_RUN === "1";
const TIER = process.env.TIER_SNAPSHOT === "1";
const MODE = (process.env.SYNC_MODE ?? "add") as "add" | "exact";
const RELATION_LIMIT = 100; // 노션 API는 한 번에 관계 100개까지 써요

const notion = new Client({ auth: token });
type Props = PageObjectResponse["properties"];

async function queryAll(dataSourceId: string): Promise<PageObjectResponse[]> {
  const out: PageObjectResponse[] = [];
  for await (const row of iteratePaginatedAPI(notion.dataSources.query, {
    data_source_id: dataSourceId,
  })) {
    if (isFullPage(row)) out.push(row);
  }
  return out;
}

function prop<T extends Props[string]["type"]>(page: PageObjectResponse, name: string, type: T) {
  const p = page.properties[name];
  if (!p) throw new Error(`속성 '${name}' 이 없어요 (페이지 ${page.id})`);
  if (p.type !== type) throw new Error(`속성 '${name}' 은 ${type} 이 아니라 ${p.type} 이에요`);
  return p as Extract<Props[string], { type: T }>;
}

/** 관계 값은 25개가 넘으면 잘려서 와요. 그럴 땐 속성 API로 끝까지 읽어요. */
async function relationIds(page: PageObjectResponse, name: string): Promise<string[]> {
  const p = prop(page, name, "relation");
  if (!(p as { has_more?: boolean }).has_more) return p.relation.map((r) => r.id);
  const ids: string[] = [];
  let cursor: string | undefined;
  do {
    const res = await notion.pages.properties.retrieve({
      page_id: page.id,
      property_id: p.id,
      start_cursor: cursor,
    });
    if (res.object !== "list") break;
    for (const item of res.results) if (item.type === "relation") ids.push(item.relation.id);
    cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined;
  } while (cursor);
  return ids;
}

function title(page: PageObjectResponse, name: string): string {
  return prop(page, name, "title").title.map((t) => t.plain_text).join("").trim();
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 템플릿으로 회고 페이지를 만들고, 템플릿이 덮을 수 있는 속성을 한 번 더 써요. */
async function createReview(p: Period, parentId: string | undefined): Promise<string> {
  const properties: Parameters<typeof notion.pages.create>[0]["properties"] = {
    [P.review.name]: { title: [{ text: { content: p.key } }] },
    [P.review.period]: { select: { name: p.label } },
    [P.review.date]: { date: { start: p.start, end: p.kind === "day" ? null : p.end } },
  };
  if (parentId) properties[P.review.upper] = { relation: [{ id: parentId }] };
  if (DRY) {
    console.log(`[dry] 새 회고 페이지 ${p.key}`);
    return `dry-${p.key}`;
  }
  let page;
  try {
    page = await notion.pages.create({
      parent: { type: "data_source_id", data_source_id: DS.review },
      properties,
      template: { type: "template_id", template_id: TEMPLATE[p.kind], timezone: TIME_ZONE },
    });
    await sleep(4000); // 템플릿은 비동기로 붙어요
    await notion.pages.update({ page_id: page.id, properties });
  } catch (err) {
    if (page) throw err;
    console.warn(`⚠️ ${p.key}: 템플릿 없이 만들어요 (${(err as Error).message})`);
    page = await notion.pages.create({
      parent: { type: "data_source_id", data_source_id: DS.review },
      properties,
    });
  }
  console.log(`새 회고 페이지 ${p.key}`);
  return page.id;
}

async function setRelation(pageId: string, key: string, name: string, current: string[], desired: Set<string>) {
  const cur = new Set(current.map(normId));
  const want = new Set([...desired].map(normId));
  const next = MODE === "exact" ? want : new Set([...cur, ...want]);
  const same = next.size === cur.size && [...next].every((id) => cur.has(id));
  if (same) return;
  let ids = [...next];
  if (ids.length > RELATION_LIMIT) {
    console.warn(`⚠️ ${key} ${name}: ${ids.length}개라 앞 ${RELATION_LIMIT}개만 연결해요`);
    ids = ids.slice(0, RELATION_LIMIT);
  }
  const added = [...next].filter((id) => !cur.has(id)).length;
  const removed = [...cur].filter((id) => !next.has(id)).length;
  console.log(`${DRY ? "[dry] " : ""}${key} ${name}: +${added} -${removed}`);
  if (DRY) return;
  await notion.pages.update({ page_id: pageId, properties: { [name]: { relation: ids.map((id) => ({ id })) } } });
}

async function main() {
  const [taskPages, folderPages, reviewPages] = await Promise.all([
    queryAll(DS.tasks),
    queryAll(DS.folder),
    queryAll(DS.review),
  ]);

  const dateOf = (pg: PageObjectResponse, name: string) => {
    const v = prop(pg, name, "date").date?.start;
    return v ? toLocalDate(v) : null;
  };
  const tasks: TaskRow[] = taskPages.map((pg) => ({
    id: pg.id,
    completedAt: dateOf(pg, P.tasks.completedAt),
    deadline: dateOf(pg, P.tasks.deadline),
    folderId: prop(pg, P.tasks.folder, "relation").relation[0]?.id ?? null,
  }));
  const folders: FolderRow[] = folderPages.map((pg) => ({
    id: pg.id,
    upperId: prop(pg, P.folder.upper, "relation").relation[0]?.id ?? null,
    habits: prop(pg, P.folder.habits, "checkbox").checkbox,
  }));

  const today = toLocalDate(new Date().toISOString());
  const plan = buildPlan(folders, tasks, today);
  console.log(`오늘 ${today} · 태스크 ${tasks.length}개 (완료 ${tasks.filter((t) => t.completedAt).length}), 폴더 ${folders.length}개, 회고 ${reviewPages.length}개`);

  // 기존 회고 페이지 찾기: ᴘᴇʀɪᴏᴅ+ᴅᴀᴛᴇ 로 먼저, 없으면 이름(2026, 2026 Q4, 2026-12, 2026-W51)으로
  const reviewByKey = new Map<string, PageObjectResponse>();
  for (const pg of reviewPages) {
    const label = prop(pg, P.review.period, "select").select?.name ?? null;
    const k = keyFromPeriod(label, prop(pg, P.review.date, "date").date?.start ?? null) ?? title(pg, P.review.name);
    if (k && !reviewByKey.has(k)) reviewByKey.set(k, pg);
  }

  // 년 → 분기 → 달 → 주 순서로 없는 페이지 만들기
  const order = { year: 0, quarter: 1, month: 2, week: 3, day: 4 } as const;
  const idByKey = new Map<string, string>();
  for (const [k, pg] of reviewByKey) idByKey.set(k, pg.id);
  const needed = [...plan.periods.values()].sort((a, b) => order[a.kind] - order[b.kind] || a.key.localeCompare(b.key));
  for (const p of needed) {
    if (idByKey.has(p.key)) continue;
    idByKey.set(p.key, await createReview(p, p.parentKey ? idByKey.get(p.parentKey) : undefined));
  }

  // 관계 맞추기
  for (const p of needed) {
    const pg = reviewByKey.get(p.key);
    const pageId = idByKey.get(p.key)!;
    const cur = async (name: string) => (pg ? await relationIds(pg, name) : []);
    if (p.kind === "month" || p.kind === "week") {
      const done = (p.kind === "month" ? plan.tasksByMonth : plan.tasksByWeek).get(p.key) ?? new Set();
      await setRelation(pageId, p.key, P.review.tasks, await cur(P.review.tasks), done);
      await setRelation(pageId, p.key, P.review.planned, await cur(P.review.planned), plan.plannedBy.get(p.key) ?? new Set());
    }
    if (p.kind !== "week") {
      await setRelation(pageId, p.key, P.review.folder, await cur(P.review.folder), plan.foldersByPeriod.get(p.key) ?? new Set());
    }
  }

  const days = reviewPages
    .filter((pg) => prop(pg, P.review.period, "select").select?.name === PERIOD.day)
    .map((pg) => ({
      id: pg.id,
      date: prop(pg, P.review.date, "date").date?.start?.slice(0, 10) ?? null,
      hasUpper: prop(pg, P.review.upper, "relation").relation.length > 0,
    }));

  // 오늘 매일 회고: 없으면 매일 회고 템플릿으로 만들고 이번 주 회고 아래에 붙여요
  if (!days.some((d) => d.date === today)) {
    const day = dayPeriod(today);
    await createReview(day, idByKey.get(day.parentKey!));
  }

  // 매일 회고 → 그 주 회고 (ᴜᴘᴘᴇʀ ʀᴇᴠɪᴇᴡ 가 비어 있을 때만)
  for (const { id, weekKey } of dayLinks(days)) {
    const weekId = idByKey.get(weekKey);
    if (!weekId) continue; // 그 주 회고가 없으면 그대로 둬요
    console.log(`${DRY ? "[dry] " : ""}매일 회고 → ${weekKey}`);
    if (!DRY) await notion.pages.update({ page_id: id, properties: { [P.review.upper]: { relation: [{ id: weekId }] } } });
  }
  if (TIER) await snapshotTiers(today, reviewByKey, idByKey);
  console.log("끝");
}

/** 진행 중인 주·달·분기·년 회고의 ᴛɪᴇʀ 칸을 지금 티어로 덮어써요. 끝난 기간은 건드리지 않아요. */
async function snapshotTiers(
  today: string,
  reviewByKey: Map<string, PageObjectResponse>,
  idByKey: Map<string, string>,
) {
  const areaPages = await queryAll(DS.area);
  const areas: AreaScore[] = areaPages.map((pg) => {
    const f = prop(pg, P.area.score, "formula").formula;
    return { name: title(pg, P.area.name), score: f.type === "number" ? (f.number ?? 0) : 0 };
  });
  const textOf = (pg: PageObjectResponse | undefined) => {
    const p = pg?.properties[P.review.tier];
    return p?.type === "rich_text" ? p.rich_text.map((t) => t.plain_text).join("") : null;
  };
  const season = seasonOf(today);
  for (const periodOf of [weekPeriod, monthPeriod, quarterPeriod, yearPeriod]) {
    const cur = periodOf(today);
    const pageId = idByKey.get(cur.key);
    if (!pageId) continue;
    const prev = periodOf(addDays(cur.start, -1));
    const baseline = baselineFor(cur.start, today, prev.end, textOf(reviewByKey.get(prev.key)) || null);
    const segs = tierSegments(season, areas, baseline);
    console.log(`${DRY ? "[dry] " : ""}${cur.key} ᴛɪᴇʀ: ${segs.map((s) => s.text).join("").replace("\n", " / ")}`);
    if (DRY || pageId.startsWith("dry-")) continue;
    await notion.pages.update({
      page_id: pageId,
      properties: {
        [P.review.tier]: {
          rich_text: segs.map((s) => ({
            text: { content: s.text },
            annotations: { bold: !!s.bold, color: s.color ?? "default" },
          })),
        },
      },
    });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
