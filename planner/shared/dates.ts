export const TIME_ZONE = "Asia/Seoul";

/** 노션 날짜(날짜만 또는 시각 포함)나 Date를 서울 기준 YYYY-MM-DD로 바꿔요. */
export function localDay(value: string | Date): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(typeof value === "string" ? new Date(value) : value);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export const dayNumber = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86_400_000;

export function addDays(d: string, n: number): string {
  const t = new Date((dayNumber(d) + n) * 86_400_000);
  return t.toISOString().slice(0, 10);
}

/** 월요일 = 0 */
export const weekday = (d: string) => (new Date(dayNumber(d) * 86_400_000).getUTCDay() + 6) % 7;
export const weekStart = (d: string) => addDays(d, -weekday(d));
export const monthKey = (d: string) => d.slice(0, 7);

export function range(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}
