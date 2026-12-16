/**
 * 회고에 남기는 티어 기록. ᴀʀᴇᴀ의 ꜱᴄᴏʀᴇ(분기 시즌 점수)를 읽어
 * "ᴡᴏʀᴋ ɢᴏʟᴅ 520 +80" 같은 줄로 만들고, 지난 기록과 비교해요.
 * 노션 ᴛɪᴇʀ 수식과 같은 구간을 써요.
 */
export const TIERS = [
  { name: "ɪʀᴏɴ", cut: 0, color: "gray" },
  { name: "ʙʀᴏɴᴢᴇ", cut: 100, color: "brown" },
  { name: "ꜱɪʟᴠᴇʀ", cut: 250, color: "gray" },
  { name: "ɢᴏʟᴅ", cut: 450, color: "yellow" },
  { name: "ᴘʟᴀᴛɪɴᴜᴍ", cut: 700, color: "green" },
  { name: "ᴅɪᴀᴍᴏɴᴅ", cut: 1000, color: "blue" },
  { name: "ᴍᴀꜱᴛᴇʀ", cut: 1400, color: "purple" },
] as const;

export type TierColor = (typeof TIERS)[number]["color"] | "default";

export function tierIndex(score: number): number {
  let idx = 0;
  TIERS.forEach((t, i) => {
    if (score >= t.cut) idx = i;
  });
  return idx;
}

/** 날짜가 속한 시즌(분기) "2026 Q4" */
export function seasonOf(date: string): string {
  return `${date.slice(0, 4)} Q${Math.ceil(Number(date.slice(5, 7)) / 3)}`;
}

export interface AreaScore {
  name: string;
  score: number;
}

const TIER_NAMES = TIERS.map((t) => t.name).join("|");
const LINE = new RegExp(`(\\S+) (${TIER_NAMES}) ([\\d,]+)`, "gu");

/** 예전에 남긴 티어 기록 글자에서 분야별 점수를 다시 읽어요. */
export function parseTierText(text: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const m of text.matchAll(LINE)) {
    if (m[1] === "합계") continue;
    out.set(m[1], Number(m[3].replace(/,/g, "")));
  }
  return out;
}

export interface Segment {
  text: string;
  bold?: boolean;
  color?: TierColor;
}

const fmt = (n: number) => n.toLocaleString("en-US");

/**
 * 티어 기록 한 덩어리를 만들어요.
 * baseline: 이 기간이 시작될 때의 분야별 점수. 모르면 null이라 증가분을 안 써요.
 */
export function tierSegments(season: string, areas: AreaScore[], baseline: Map<string, number> | null): Segment[] {
  const rows = [...areas].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const total = rows.reduce((s, a) => s + a.score, 0);
  const segs: Segment[] = [];
  const delta = (now: number, before: number | undefined) => {
    if (!baseline) return "";
    const d = now - (before ?? 0);
    return d > 0 ? ` +${fmt(d)}` : d < 0 ? ` ${fmt(d)}` : "";
  };
  const baseTotal = baseline ? [...baseline.values()].reduce((s, n) => s + n, 0) : 0;
  segs.push({ text: `${season} 시즌 · 합계 ${fmt(total)}점`, bold: true });
  const dt = delta(total, baseTotal);
  if (dt) segs.push({ text: dt, color: "green" });
  segs.push({ text: "\n" });
  rows.forEach((a, i) => {
    const idx = tierIndex(a.score);
    const t = TIERS[idx];
    if (i > 0) segs.push({ text: " · ", color: "gray" });
    segs.push({ text: `${a.name} ` });
    segs.push({ text: t.name, bold: true, color: t.color });
    segs.push({ text: ` ${fmt(a.score)}` });
    const d = delta(a.score, baseline?.get(a.name));
    if (d) segs.push({ text: d, color: "green" });
    const before = baseline?.get(a.name);
    if (baseline && tierIndex(before ?? 0) < idx) segs.push({ text: " ▲", color: t.color });
  });
  return segs;
}

/**
 * 이 기간이 시작될 때 점수를 정해요.
 * 지난 같은 종류 회고가 같은 시즌에 끝났으면 그 기록, 시즌이 바뀌었으면 0부터,
 * 같은 시즌인데 기록이 없으면 모름(null).
 */
export function baselineFor(
  periodStart: string,
  today: string,
  prevEnd: string | null,
  prevText: string | null,
): Map<string, number> | null {
  if (seasonOf(periodStart) !== seasonOf(today)) return new Map(); // 기간 중에 시즌이 새로 시작됨
  if (!prevEnd || seasonOf(prevEnd) !== seasonOf(today)) return new Map(); // 이 기간이 시즌 첫 기간
  if (!prevText) return null;
  const parsed = parseTierText(prevText);
  return parsed.size ? parsed : null;
}
