// 노션 속성 값을 평범한 값으로 바꾸는 작은 함수들이에요.
type Prop = Record<string, any> | undefined;

const plain = (rich: any[] | undefined) => (rich ?? []).map((r) => r.plain_text ?? "").join("");

export const title = (p: Prop) => (p?.type === "title" ? plain(p.title) : "");
export const text = (p: Prop) => (p?.type === "rich_text" ? plain(p.rich_text) : "");
export const checkbox = (p: Prop) => p?.type === "checkbox" && p.checkbox === true;
export const select = (p: Prop): string | null => (p?.type === "select" ? (p.select?.name ?? null) : null);
export const dateStart = (p: Prop): string | null => (p?.type === "date" ? (p.date?.start ?? null) : null);
export const dateEnd = (p: Prop): string | null => (p?.type === "date" ? (p.date?.end ?? null) : null);
export const relationIds = (p: Prop): string[] => (p?.type === "relation" ? (p.relation ?? []).map((r: any) => r.id) : []);

/** 쓰기용 */
export const W = {
  title: (s: string) => ({ title: [{ type: "text", text: { content: s } }] }),
  text: (s: string) => ({ rich_text: s ? [{ type: "text", text: { content: s } }] : [] }),
  checkbox: (b: boolean) => ({ checkbox: b }),
  date: (d: string | null) => ({ date: d ? { start: d } : null }),
  select: (name: string | null) => ({ select: name ? { name } : null }),
  relation: (ids: string[]) => ({ relation: ids.map((id) => ({ id })) }),
};
