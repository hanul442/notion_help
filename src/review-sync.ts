/**
 * 완료된 ᴛᴀꜱᴋꜱ·ꜰᴏʟᴅᴇʀ를 ʀᴇᴠɪᴇᴡ DB의 년·분기·달 페이지에 연결해요.
 *
 * 환경 변수
 *   NOTION_TOKEN  노션 내부 통합 토큰 (ᴅᴀᴛᴀʙᴀꜱᴇ 페이지에 연결돼 있어야 해요)
 *   DRY_RUN=1     노션을 바꾸지 않고 할 일만 출력
 *   SYNC_MODE     add(기본): 없는 연결만 추가 / exact: 계획에 없는 연결은 뺌
 */
import { Client, isFullPage, iteratePaginatedAPI } from "@notionhq/client";
import type { PageObjectResponse } from "@notionhq/client";
import { DS, P } from "./config.ts";
import {
  buildPlan,
  normId,
  toLocalDate,
  type FolderRow,
  type Period,
  type TaskRow,
} from "./lib.ts";

const token = process.env.NOTION_TOKEN;
if (!token) throw new Error("NOTION_TOKEN 이 없어요");
const DRY = process.env.DRY_RUN === "1";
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

const kpt = (heading: string, text: string) => [
  { object: "block" as const, type: "heading_2" as const, heading_2: { rich_text: [{ type: "text" as const, text: { content: heading } }] } },
  { object: "block" as const, type: "paragraph" as const, paragraph: { rich_text: [{ type: "text" as const, text: { content: text } }] } },
];

async function createReview(p: Period, parentId: string | undefined): Promise<string> {
  const properties: Parameters<typeof notion.pages.create>[0]["properties"] = {
    [P.review.name]: { title: [{ text: { content: p.key } }] },
    [P.review.period]: { select: { name: p.label } },
    [P.review.date]: { date: { start: p.start, end: p.end } },
  };
  if (parentId) properties[P.review.upper] = { relation: [{ id: parentId }] };
  if (DRY) {
    console.log(`[dry] 새 회고 페이지 ${p.key}`);
    return `dry-${p.key}`;
  }
  const page = await notion.pages.create({
    parent: { type: "data_source_id", data_source_id: DS.review },
    properties,
    children:
      p.kind === "month"
        ? [
            ...kpt("ᴋᴇᴇᴘ", "이번 달 잘돼서 계속 가져갈 것"),
            ...kpt("ᴘʀᴏʙʟᴇᴍ", "막혔거나 아쉬웠던 것"),
            ...kpt("ᴛʀʏ", "다음 달에 바꿔 볼 것"),
            ...kpt("ʜɪɢʜʟɪɢʜᴛ", "이번 달 가장 기억에 남는 장면"),
          ]
        : undefined,
  });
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

  const tasks: TaskRow[] = taskPages.map((pg) => {
    const done = prop(pg, P.tasks.completedAt, "date").date?.start;
    const folder = prop(pg, P.tasks.folder, "relation").relation[0]?.id ?? null;
    return { id: pg.id, completedAt: done ? toLocalDate(done) : null, folderId: folder };
  });
  const folders: FolderRow[] = folderPages.map((pg) => ({
    id: pg.id,
    upperId: prop(pg, P.folder.upper, "relation").relation[0]?.id ?? null,
    habits: prop(pg, P.folder.habits, "checkbox").checkbox,
  }));

  const plan = buildPlan(folders, tasks);
  console.log(`태스크 ${tasks.length}개 (완료 ${tasks.filter((t) => t.completedAt).length}), 폴더 ${folders.length}개, 회고 ${reviewPages.length}개`);

  // 이름(2026, 2026 Q4, 2026-12)으로 기존 회고 페이지 찾기
  const reviewByKey = new Map<string, PageObjectResponse>();
  for (const pg of reviewPages) {
    const k = title(pg, P.review.name);
    if (k && !reviewByKey.has(k)) reviewByKey.set(k, pg);
  }

  // 년 → 분기 → 달 순서로 없는 페이지 만들기
  const order = { year: 0, quarter: 1, month: 2 } as const;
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
    if (p.kind === "month") {
      const cur = pg ? await relationIds(pg, P.review.tasks) : [];
      await setRelation(pageId, p.key, P.review.tasks, cur, plan.tasksByMonth.get(p.key) ?? new Set());
    }
    const curF = pg ? await relationIds(pg, P.review.folder) : [];
    await setRelation(pageId, p.key, P.review.folder, curF, plan.foldersByPeriod.get(p.key) ?? new Set());
  }
  console.log("끝");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
