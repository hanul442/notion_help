// 카카오·구글 북스 응답 정리와 책등 색처럼 노션을 거치지 않는 계산들.
// (알라딘 응답 정리도 남겨 둬요. 지금은 알라딘이 새 키를 내주지 않아요.)

export interface AladinItem {
  title: string;
  author: string;
  publisher: string;
  pubDate: string; // YYYY-MM-DD
  isbn13: string;
  cover: string;
  link: string;
  categoryName: string;
  subInfo?: { itemPage?: number };
}

export interface BookInfo {
  title: string;
  author: string;
  publisher: string;
  pubDate: string | null;
  isbn13: string;
  cover: string;
  link: string;
  genre: string | null;
  pages: number | null;
}

/** 알라딘 JSON은 가끔 끝에 ; 가 붙거나 제어문자가 섞여 와요. */
export function parseAladin(text: string): AladinItem[] {
  const cleaned = text.trim().replace(/;\s*$/, "").replace(/[\u0000-\u001f]+/g, " ");
  const data = JSON.parse(cleaned) as { item?: AladinItem[]; errorCode?: number; errorMessage?: string };
  if (data.errorCode) throw new Error(`알라딘 오류 ${data.errorCode}: ${data.errorMessage}`);
  return data.item ?? [];
}

/** "국내도서>소설/시/희곡>한국소설>2000년대 이후 한국소설" → "소설/시/희곡" */
export function genreFrom(category: string): string | null {
  const parts = category.split(">").map((s) => s.trim()).filter(Boolean);
  const g = parts[1] ?? parts[0];
  return g ? g.replace(/,/g, "·").slice(0, 100) : null;
}

/** 제목 뒤 " - 부제" 는 잘라서 책등에 짧게 보이게 해요. */
export const shortTitle = (t: string) => t.split(" - ")[0].trim();

export function toBookInfo(item: AladinItem): BookInfo {
  return {
    title: shortTitle(item.title),
    author: item.author.replace(/\s*\(지은이\)/g, "").trim(),
    publisher: item.publisher,
    pubDate: /^\d{4}-\d{2}-\d{2}$/.test(item.pubDate) ? item.pubDate : null,
    isbn13: item.isbn13,
    cover: item.cover.replace("coversum", "cover500").replace("cover200", "cover500"),
    link: item.link,
    genre: genreFrom(item.categoryName ?? ""),
    pages: item.subInfo?.itemPage ?? null,
  };
}

/** 책등 색: 제목에서 정해지는 차분한 색. 노션에서 직접 바꾸면 그 값을 써요. */
const SPINE_PALETTE = [
  "#2F3E46", "#354F52", "#52796F", "#6B705C", "#A5A58D", "#3D405B", "#81B29A",
  "#E07A5F", "#9C6644", "#7F5539", "#283618", "#606C38", "#BC6C25", "#5E548E",
  "#9F86C0", "#22223B", "#4A4E69", "#9A8C98", "#C9ADA7", "#1D3557", "#457B9D",
];
export function spineColor(seed: string): string {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  return SPINE_PALETTE[(h >>> 0) % SPINE_PALETTE.length];
}

export const isHex = (s: string) => /^#[0-9a-fA-F]{6}$/.test(s.trim());

export function normalizeIsbn(s: string): string {
  return s.replace(/[^0-9Xx]/g, "").toUpperCase();
}

// ── 카카오 책 검색 (https://dapi.kakao.com/v3/search/book) ──
export interface KakaoBook {
  title: string;
  contents?: string;
  url: string;
  isbn: string; // "ISBN10 ISBN13" 공백 구분, 한쪽만 있을 수도
  datetime: string; // ISO 8601
  authors: string[];
  translators?: string[];
  publisher: string;
  thumbnail: string;
}

export function pickIsbn13(isbn: string): string {
  const parts = isbn.split(/\s+/).map(normalizeIsbn).filter(Boolean);
  return parts.find((p) => p.length === 13) ?? parts[0] ?? "";
}

/** 카카오 미리보기 주소의 fname 에 원본 표지 주소가 들어 있어요. */
export function kakaoCover(thumb: string): string {
  if (!thumb) return "";
  try {
    const f = new URL(thumb).searchParams.get("fname");
    if (f) return f.replace(/^http:/, "https:");
  } catch {}
  return thumb;
}

export function fromKakao(d: KakaoBook): BookInfo {
  const date = d.datetime?.slice(0, 10);
  return {
    title: shortTitle(d.title),
    author: d.authors.join(", "),
    publisher: d.publisher,
    pubDate: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
    isbn13: pickIsbn13(d.isbn),
    cover: kakaoCover(d.thumbnail),
    link: d.url,
    genre: null,
    pages: null,
  };
}

// ── 구글 북스 (키 없이도 돼요). 카카오에 없는 쪽수·분류를 채우는 데 써요 ──
export interface GoogleVolume {
  volumeInfo: {
    title: string;
    subtitle?: string;
    authors?: string[];
    publisher?: string;
    publishedDate?: string;
    industryIdentifiers?: { type: string; identifier: string }[];
    pageCount?: number;
    categories?: string[];
    imageLinks?: { thumbnail?: string; smallThumbnail?: string };
    infoLink?: string;
  };
}

export function fromGoogle(v: GoogleVolume): BookInfo {
  const i = v.volumeInfo;
  const ids = i.industryIdentifiers ?? [];
  const isbn13 = ids.find((x) => x.type === "ISBN_13")?.identifier ?? ids.find((x) => x.type === "ISBN_10")?.identifier ?? "";
  const d = i.publishedDate ?? "";
  const pub = /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : /^\d{4}-\d{2}$/.test(d) ? `${d}-01` : /^\d{4}$/.test(d) ? `${d}-01-01` : null;
  const img = (i.imageLinks?.thumbnail ?? i.imageLinks?.smallThumbnail ?? "").replace(/^http:/, "https:").replace("&edge=curl", "");
  return {
    title: shortTitle(i.title),
    author: (i.authors ?? []).join(", "),
    publisher: i.publisher ?? "",
    pubDate: pub,
    isbn13: normalizeIsbn(isbn13),
    cover: img,
    link: i.infoLink ?? "",
    genre: i.categories?.[0]?.replace(/,/g, "·").slice(0, 100) ?? null,
    pages: i.pageCount && i.pageCount > 0 ? i.pageCount : null,
  };
}

/** 앞의 정보를 기준으로, 빈 칸만 뒤의 정보로 채워요. */
export function mergeInfo(a: BookInfo, b: BookInfo | null): BookInfo {
  if (!b) return a;
  const out = { ...a };
  for (const k of Object.keys(a) as (keyof BookInfo)[]) {
    if (out[k] === null || out[k] === "") (out as Record<string, unknown>)[k] = b[k];
  }
  return out;
}

// ── 국립중앙도서관 ISBN 서지정보 (https://www.nl.go.kr/seoji/SearchApi.do) ──
// 한국 책의 쪽수와 분류(KDC)가 가장 정확해요. 값은 모두 문자열로 와요.
export interface NlkDoc {
  TITLE?: string;
  AUTHOR?: string;
  PUBLISHER?: string;
  EA_ISBN?: string;
  PAGE?: string; // "304", "304 p.", "xii, 304p" 처럼 와요
  KDC?: string; // "813.7"
  SUBJECT?: string; // KDC 대분류 숫자 한 자리일 때가 많아요
  EA_ADD_CODE?: string; // 부가기호 "03810": 뒤 세 자리가 내용 분류
  TITLE_URL?: string; // 표지
  REAL_PUBLISH_DATE?: string; // "20240115"
  PUBLISH_PREDATE?: string;
}

/** 쪽수 글자에서 가장 큰 숫자를 쪽수로 봐요. "xii, 304p" → 304 */
export function nlkPages(s: string | undefined): number | null {
  const nums = (s ?? "").match(/\d+/g)?.map(Number).filter((n) => n > 0 && n < 20000) ?? [];
  return nums.length ? Math.max(...nums) : null;
}

const KDC_MAIN = ["총류", "철학", "종교", "사회과학", "자연과학", "기술과학", "예술", "언어", "문학", "역사"];
// 문학(8xx)은 세 번째 자리가 형식이에요. 810 한국문학, 813 한국소설 …
const KDC_LIT = ["문학", "시", "희곡", "소설", "에세이", "연설·웅변", "일기·서간", "풍자·유머", "르포·기타", "문학"];

/** KDC 번호를 노션 장르 이름으로. 문학은 형식까지, 나머지는 대분류로. */
export function kdcGenre(kdc: string | undefined): string | null {
  const m = (kdc ?? "").trim().match(/^(\d)(\d)?(\d)?/);
  if (!m) return null;
  const main = Number(m[1]);
  if (main === 8 && m[3] !== undefined) return KDC_LIT[Number(m[3])];
  return KDC_MAIN[main];
}

/** 부가기호 뒤 세 자리도 KDC 식이라, KDC가 비었을 때 대신 써요. "03810" → "810" */
export function addCodeKdc(code: string | undefined): string | null {
  const c = (code ?? "").replace(/\D/g, "");
  return c.length === 5 ? c.slice(2) : null;
}

function ymd(s: string | undefined): string | null {
  const d = (s ?? "").replace(/\D/g, "");
  return d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : null;
}

export function fromNlk(d: NlkDoc): BookInfo {
  return {
    title: shortTitle(d.TITLE ?? ""),
    author: (d.AUTHOR ?? "").replace(/\s*(지음|지은이|글|저)\s*$/, "").trim(),
    publisher: d.PUBLISHER ?? "",
    pubDate: ymd(d.REAL_PUBLISH_DATE) ?? ymd(d.PUBLISH_PREDATE),
    isbn13: normalizeIsbn(d.EA_ISBN ?? ""),
    cover: (d.TITLE_URL ?? "").replace(/^http:/, "https:"),
    link: "",
    genre: kdcGenre(d.KDC) ?? kdcGenre(addCodeKdc(d.EA_ADD_CODE) ?? undefined),
    pages: nlkPages(d.PAGE),
  };
}
