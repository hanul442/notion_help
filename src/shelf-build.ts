/**
 * ʙᴏᴏᴋꜱ DB를 읽어 책등 서재 위젯(dist/shelf/index.html)을 만들어요.
 * GitHub Pages에 올린 뒤 노션에 /embed 로 붙이면 돼요.
 *
 * 환경 변수: NOTION_TOKEN, OUT_DIR(기본 dist/shelf)
 */
import { Client, isFullPage, iteratePaginatedAPI } from "@notionhq/client";
import type { PageObjectResponse } from "@notionhq/client";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { BOOKS } from "./config.ts";
import { isHex, spineColor } from "./books-lib.ts";

const token = process.env.NOTION_TOKEN;
if (!token) throw new Error("NOTION_TOKEN 이 없어요");
const OUT = process.env.OUT_DIR ?? "dist/shelf";
const notion = new Client({ auth: token });
const P = BOOKS.p;

export interface ShelfBook {
  title: string;
  author: string;
  status: string;
  pages: number | null;
  color: string;
  cover: string | null;
  link: string | null;
  rating: string | null;
  finished: string | null;
}

const plain = (page: PageObjectResponse, name: string): string => {
  const p = page.properties[name];
  if (!p) return "";
  if (p.type === "title") return p.title.map((t) => t.plain_text).join("").trim();
  if (p.type === "rich_text") return p.rich_text.map((t) => t.plain_text).join("").trim();
  return "";
};

function toShelf(page: PageObjectResponse): ShelfBook | null {
  const pr = page.properties;
  const title = plain(page, P.name);
  if (!title) return null;
  const status = pr[P.status]?.type === "status" ? (pr[P.status] as any).status?.name ?? "" : "";
  const files = pr[P.cover]?.type === "files" ? (pr[P.cover] as any).files : [];
  const cover = files[0]?.external?.url ?? files[0]?.file?.url ?? null;
  const spine = plain(page, P.spine);
  return {
    title,
    author: plain(page, P.author),
    status,
    pages: pr[P.pages]?.type === "number" ? (pr[P.pages] as any).number : null,
    color: isHex(spine) ? spine.trim() : spineColor(title),
    cover: cover && !cover.includes("X-Amz") ? cover : null, // 노션 업로드 파일 주소는 1시간 뒤 만료돼서 빼요
    link: pr[P.link]?.type === "url" ? (pr[P.link] as any).url : null,
    rating: pr[P.rating]?.type === "select" ? (pr[P.rating] as any).select?.name ?? null : null,
    finished: pr[P.finished]?.type === "date" ? (pr[P.finished] as any).date?.start ?? null : null,
  };
}

async function main() {
  const books: ShelfBook[] = [];
  for await (const r of iteratePaginatedAPI(notion.dataSources.query, { data_source_id: BOOKS.ds }))
    if (isFullPage(r)) {
      const b = toShelf(r);
      if (b) books.push(b);
    }
  books.sort((a, b) => (b.finished ?? "").localeCompare(a.finished ?? "") || a.title.localeCompare(b.title, "ko"));
  const template = await readFile(new URL("../shelf/template.html", import.meta.url), "utf8");
  const json = JSON.stringify(books).replace(/</g, "\\u003c");
  await mkdir(OUT, { recursive: true });
  await writeFile(`${OUT}/index.html`, template.replace("/*__BOOKS__*/[]", json));
  console.log(`책 ${books.length}권으로 서재 위젯을 만들었어요 → ${OUT}/index.html`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
