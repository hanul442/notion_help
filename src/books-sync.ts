/**
 * ʙᴏᴏᴋꜱ DB에서 ꜰᴇᴛᴄʜᴇᴅ 가 꺼진 책을 알라딘으로 찾아 채워요.
 * ISBN이 있으면 ISBN으로, 없으면 제목으로 첫 번째 결과를 써요.
 *
 * 환경 변수: NOTION_TOKEN, ALADIN_TTB_KEY, DRY_RUN=1
 */
import { Client, isFullPage, iteratePaginatedAPI } from "@notionhq/client";
import type { PageObjectResponse } from "@notionhq/client";
import { BOOKS } from "./config.ts";
import { normalizeIsbn, parseAladin, spineColor, toBookInfo, type BookInfo } from "./books-lib.ts";

const token = process.env.NOTION_TOKEN;
const ttb = process.env.ALADIN_TTB_KEY;
if (!token) throw new Error("NOTION_TOKEN 이 없어요");
if (!ttb) throw new Error("ALADIN_TTB_KEY 가 없어요");
const DRY = process.env.DRY_RUN === "1";
const notion = new Client({ auth: token });
const P = BOOKS.p;

const ALADIN = "https://www.aladin.co.kr/ttb/api";
async function aladin(path: string, params: Record<string, string>): Promise<BookInfo | null> {
  const url = new URL(`${ALADIN}/${path}`);
  for (const [k, v] of Object.entries({ ttbkey: ttb!, output: "js", Version: "20131101", Cover: "Big", ...params }))
    url.searchParams.set(k, v);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`알라딘 HTTP ${res.status}`);
  const item = parseAladin(await res.text())[0];
  return item ? toBookInfo(item) : null;
}

async function lookup(isbn: string | null, title: string): Promise<BookInfo | null> {
  if (isbn) {
    const found = await aladin("ItemLookUp.aspx", {
      itemIdType: isbn.length === 13 ? "ISBN13" : "ISBN",
      ItemId: isbn,
      OptResult: "itemPage",
    });
    if (found) return found;
  }
  if (!title) return null;
  const hit = await aladin("ItemSearch.aspx", { Query: title, QueryType: "Title", MaxResults: "1", SearchTarget: "Book" });
  if (!hit) return null;
  // 검색 결과에는 쪽수가 없어서 ISBN으로 한 번 더 봐요
  return (await aladin("ItemLookUp.aspx", { itemIdType: "ISBN13", ItemId: hit.isbn13, OptResult: "itemPage" })) ?? hit;
}

const text = (page: PageObjectResponse, name: string) => {
  const p = page.properties[name];
  if (p?.type === "title") return p.title.map((t) => t.plain_text).join("").trim();
  if (p?.type === "rich_text") return p.rich_text.map((t) => t.plain_text).join("").trim();
  return "";
};
const rt = (s: string) => ({ rich_text: s ? [{ type: "text" as const, text: { content: s.slice(0, 2000) } }] : [] });

async function main() {
  const rows: PageObjectResponse[] = [];
  for await (const r of iteratePaginatedAPI(notion.dataSources.query, {
    data_source_id: BOOKS.ds,
    filter: { property: P.fetched, checkbox: { equals: false } },
  })) if (isFullPage(r)) rows.push(r);

  console.log(`채울 책 ${rows.length}권`);
  for (const page of rows) {
    const title = text(page, P.name);
    const isbn = normalizeIsbn(text(page, P.isbn)) || null;
    if (!title && !isbn) continue;
    const info = await lookup(isbn, title);
    if (!info) {
      console.warn(`못 찾음: ${title || isbn}`);
      continue;
    }
    console.log(`${DRY ? "[dry] " : ""}${title || isbn} → ${info.title} / ${info.author}`);
    if (DRY) continue;
    const spine = text(page, P.spine);
    await notion.pages.update({
      page_id: page.id,
      cover: { type: "external", external: { url: info.cover } },
      properties: {
        [P.name]: { title: [{ type: "text", text: { content: title || info.title } }] },
        [P.isbn]: rt(info.isbn13),
        [P.author]: rt(info.author),
        [P.publisher]: rt(info.publisher),
        [P.pubDate]: { date: info.pubDate ? { start: info.pubDate } : null },
        [P.genre]: { select: info.genre ? { name: info.genre } : null },
        [P.pages]: { number: info.pages },
        [P.cover]: { files: [{ type: "external", name: "cover", external: { url: info.cover } }] },
        [P.link]: { url: info.link },
        [P.spine]: rt(spine || spineColor(info.title)),
        [P.fetched]: { checkbox: true },
      },
    });
    await new Promise((r) => setTimeout(r, 350)); // 노션 요청 속도 제한(초당 3회)
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
