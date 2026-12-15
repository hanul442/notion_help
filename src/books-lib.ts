// 알라딘 응답 정리와 책등 색처럼 노션을 거치지 않는 계산들.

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
