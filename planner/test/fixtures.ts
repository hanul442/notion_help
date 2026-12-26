// 노션 API가 돌려주는 페이지 모양을 흉내 낸 작은 도우미예요.
import { P, HABITS } from "../src/schema";

const rt = (s: string) => [{ plain_text: s }];
export const tTitle = (s: string) => ({ type: "title", title: rt(s) });
export const tText = (s: string) => ({ type: "rich_text", rich_text: s ? rt(s) : [] });
export const tDate = (d: string | null) => ({ type: "date", date: d ? { start: d, end: null } : null });
export const tCheck = (b: boolean) => ({ type: "checkbox", checkbox: b });
export const tSelect = (n: string | null) => ({ type: "select", select: n ? { name: n } : null });
export const tRel = (ids: string[]) => ({ type: "relation", relation: ids.map((id) => ({ id })) });

export const areaPage = (id: string, name: string) => ({ id, properties: { [P.area.name]: tTitle(name) } });

export const folderPage = (id: string, o: { name: string; parent?: string; start?: string; end?: string; area?: string }) => ({
  id,
  properties: {
    [P.folder.name]: tTitle(o.name),
    [P.folder.goal]: tText(""),
    [P.folder.area]: tRel(o.area ? [o.area] : []),
    [P.folder.upper]: tRel(o.parent ? [o.parent] : []),
    [P.folder.start]: tDate(o.start ?? null),
    [P.folder.end]: tDate(o.end ?? null),
    [P.folder.habits]: tCheck(false),
  },
});

export const taskPage = (
  id: string,
  o: { name: string; folder?: string; done?: string | null; deadline?: string | null; first?: string | null; now?: boolean; size?: string; state?: string | null; created?: string },
) => ({
  id,
  created_time: o.created ?? "2026-12-01T00:00:00.000Z",
  properties: {
    [P.tasks.state]: tSelect(o.state ?? null),
    [P.tasks.firstDeadline]: tDate(o.first ?? null),
    [P.tasks.name]: tTitle(o.name),
    [P.tasks.now]: tCheck(o.now ?? false),
    [P.tasks.deadline]: tDate(o.deadline ?? null),
    [P.tasks.completedAt]: tDate(o.done ?? null),
    [P.tasks.size]: tSelect(o.size ?? null),
    [P.tasks.folder]: tRel(o.folder ? [o.folder] : []),
    [P.tasks.area]: tRel([]),
    [P.tasks.upper]: tRel([]),
  },
});

export const dayReviewPage = (id: string, date: string, habits: Partial<Record<keyof typeof HABITS, boolean>> = {}) => ({
  id,
  created_time: `${date}T00:00:00.000Z`,
  properties: {
    [P.review.date]: tDate(date),
    [P.review.keep]: tText(""),
    [P.review.problem]: tText(""),
    [P.review.try]: tText(""),
    ...Object.fromEntries(Object.entries(HABITS).map(([k, p]) => [p, tCheck(habits[k as keyof typeof HABITS] ?? false)])),
  },
});

export const memoPage = (id: string, name: string, folder?: string) => ({
  id,
  created_time: "2026-12-20T00:00:00.000Z",
  properties: {
    [P.memo.name]: tTitle(name),
    [P.memo.type]: tSelect("아이디어"),
    [P.memo.folder]: tRel(folder ? [folder] : []),
    [P.memo.done]: tCheck(false),
  },
});
