/**
 * ʙᴏᴏᴋꜱ DB에서 ꜰᴇᴛᴄʜᴇᴅ 가 꺼진 책을 찾아 정보를 채워요.
 * 1) 카카오 책 검색(한국 책에 강해요): 제목·저자·출판사·출간일·ISBN·표지·링크
 * 2) 국립중앙도서관 ISBN 서지정보: 쪽수와 분류(KDC → 장르). 한국 책에 가장 정확해요
 * 3) 구글 북스(키 없이도 돼요): 그래도 빈 칸, 앞에서 못 찾은 책
 * ISBN이 있으면 ISBN으로, 없으면 제목으로 첫 번째 결과를 써요.
 * 쪽수·장르를 못 채웠는데 어느 곳이 잠깐 막혀 있었다면(429·5xx) 다음 실행 때 다시 해요.
 *
 * 환경 변수: NOTION_TOKEN, KAKAO_REST_KEY(없으면 구글 북스만), NL_CERT_KEY(선택),
 *            GOOGLE_BOOKS_KEY(선택), DRY_RUN=1
 */
import { Client, isFullPage, iteratePaginatedAPI } from "@notionhq/client";
import type { PageObjectResponse } from "@notionhq/client";
import { BOOKS } from "./config.ts";
import {
  fromGoogle, fromKakao, fromNlk, mergeInfo, normalizeIsbn, spineColor,
  type BookInfo, type GoogleVolume, type KakaoBook, type NlkDoc,
} from "./books-lib.ts";

const token = process.env.NOTION_TOKEN;
const kakaoKey = process.env.KAKAO_REST_KEY?.trim();
const googleKey = process.env.GOOGLE_BOOKS_KEY?.trim();
let nlKey = process.env.NL_CERT_KEY?.trim();
if (!token) throw new Error("NOTION_TOKEN 이 없어요");
if (!kakaoKey) console.warn("KAKAO_REST_KEY 가 없어서 구글 북스로만 찾아요. 한국 책은 덜 찾아질 수 있어요.");
if (!nlKey) console.warn("NL_CERT_KEY 가 없어서 쪽수·장르는 구글 북스에만 기대요.");

/** 잠깐 막힌 응답(요청 한도, 서버 오류). 이번 실행에서 이런 게 있었으면 빈 칸이 있는 책은 다시 시도해요. */
let transientFail = false;
const isTransient = (status: number) => status === 429 || status >= 500;
const DRY = process.env.DRY_RUN === "1";
const notion = new Client({ auth: token });
const P = BOOKS.p;

async function kakao(query: string, target: "isbn" | "title"): Promise<BookInfo | null> {
  if (!kakaoKey) return null;
  const url = new URL("https://dapi.kakao.com/v3/search/book");
  url.searchParams.set("query", query);
  url.searchParams.set("target", target);
  url.searchParams.set("size", "1");
  const res = await fetch(url, { headers: { Authorization: `KakaoAK ${kakaoKey}` } });
  if (res.status === 401 || res.status === 403)
    throw new Error(`카카오 키가 안 맞아요(HTTP ${res.status}). REST API 키인지, 앱에서 카카오 검색을 켰는지 봐 주세요.`);
  if (!res.ok) throw new Error(`카카오 HTTP ${res.status}`);
  const data = (await res.json()) as { documents?: KakaoBook[] };
  const d = data.documents?.[0];
  return d ? fromKakao(d) : null;
}

async function google(q: string): Promise<BookInfo | null> {
  const url = new URL("https://www.googleapis.com/books/v1/volumes");
  url.searchParams.set("q", q);
  url.searchParams.set("maxResults", "1");
  if (googleKey) url.searchParams.set("key", googleKey);
  const res = await fetch(url);
  if (!res.ok) {
    console.warn(`구글 북스 HTTP ${res.status}`);
    if (isTransient(res.status)) transientFail = true;
    return null;
  }
  const data = (await res.json()) as { items?: GoogleVolume[] };
  const v = data.items?.[0];
  return v ? fromGoogle(v) : null;
}

/** 국립중앙도서관은 ISBN으로만 찾아요(제목 검색은 결과가 너무 넓어요). */
async function nlk(isbn: string): Promise<BookInfo | null> {
  if (!nlKey) return null;
  const url = new URL("https://www.nl.go.kr/seoji/SearchApi.do");
  url.searchParams.set("cert_key", nlKey);
  url.searchParams.set("result_style", "json");
  url.searchParams.set("page_no", "1");
  url.searchParams.set("page_size", "1");
  url.searchParams.set("isbn", isbn);
  let res: Response;
  try {
    res = await fetch(url);
  } catch (e) {
    console.warn(`국립중앙도서관 연결 실패: ${(e as Error).message}`);
    transientFail = true;
    return null;
  }
  if (!res.ok) {
    console.warn(`국립중앙도서관 HTTP ${res.status}`);
    if (isTransient(res.status)) transientFail = true;
    return null;
  }
  const raw = await res.text();
  let data: { docs?: NlkDoc[]; RESULT?: string; ERR_MESSAGE?: string };
  try {
    data = JSON.parse(raw);
  } catch {
    // 키가 틀리면 JSON 대신 안내 글이 와요. 이번 실행에서는 도서관을 빼고 계속해요.
    console.warn("국립중앙도서관 응답을 못 읽었어요. NL_CERT_KEY 가 맞는지 봐 주세요. 이번엔 빼고 진행해요.");
    nlKey = undefined;
    return null;
  }
  if (data.RESULT === "ERROR") {
    console.warn(`국립중앙도서관 오류: ${data.ERR_MESSAGE ?? "알 수 없음"}. 이번엔 빼고 진행해요.`);
    nlKey = undefined;
    return null;
  }
  const d = data.docs?.[0];
  return d ? fromNlk(d) : null;
}

async function lookup(isbn: string | null, title: string): Promise<BookInfo | null> {
  let info: BookInfo | null = null;
  if (isbn) info = await kakao(isbn, "isbn");
  if (!info && title) info = await kakao(title, "title");
  const nIsbn = info?.isbn13 || isbn;
  if (nIsbn) {
    const n = await nlk(nIsbn);
    info = info ? mergeInfo(info, n && n.isbn13 === normalizeIsbn(nIsbn) ? n : null) : n;
  }
  if (info && info.pages !== null && info.genre !== null) return info; // 다 찼으면 구글은 안 불러요
  const gIsbn = info?.isbn13 || isbn;
  const g = gIsbn ? await google(`isbn:${gIsbn}`) : title ? await google(`intitle:${title}`) : null;
  if (!info) return g;
  return mergeInfo(info, g && (!gIsbn || g.isbn13 === normalizeIsbn(gIsbn)) ? g : null);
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
    transientFail = false;
    const info = await lookup(isbn, title);
    if (!info) {
      console.warn(`못 찾음: ${title || isbn}`);
      continue;
    }
    const retry = transientFail && (info.pages === null || info.genre === null);
    transientFail = false;
    console.log(`${DRY ? "[dry] " : ""}${title || isbn} → ${info.title} / ${info.author} / ${info.pages ?? "?"}쪽 / ${info.genre ?? "?"}${retry ? " (빈 칸은 다음에 다시)" : ""}`);
    if (DRY) continue;
    const spine = text(page, P.spine);
    await notion.pages.update({
      page_id: page.id,
      ...(info.cover ? { cover: { type: "external" as const, external: { url: info.cover } } } : {}),
      properties: {
        [P.name]: { title: [{ type: "text", text: { content: title || info.title } }] },
        [P.isbn]: rt(info.isbn13),
        [P.author]: rt(info.author),
        [P.publisher]: rt(info.publisher),
        [P.pubDate]: { date: info.pubDate ? { start: info.pubDate } : null },
        [P.genre]: { select: info.genre ? { name: info.genre } : null },
        [P.pages]: { number: info.pages },
        [P.cover]: { files: info.cover ? [{ type: "external", name: "cover", external: { url: info.cover } }] : [] },
        [P.link]: { url: info.link || null },
        [P.spine]: rt(spine || spineColor(info.title)),
        [P.fetched]: { checkbox: !retry },
      },
    });
    await new Promise((r) => setTimeout(r, 350)); // 노션 요청 속도 제한(초당 3회)
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
