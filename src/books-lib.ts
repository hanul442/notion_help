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
