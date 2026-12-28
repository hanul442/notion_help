import { beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../src/index";
import type { Env } from "../src/env";
import { HABIT_FOLDERS } from "../src/schema";
import { BACKUP_KIND } from "../src/api";
import { resetSchemaCache } from "../src/sql";
import { currentPeriods, isoWeek } from "../src/db";
import { localDay } from "../shared/dates";
import { fakeD1 } from "./d1";

const today = localDay(new Date());
const AREA = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const TASK_ID = "11111111-1111-1111-1111-111111111111";
const FOLDER_ID = "22222222-2222-2222-2222-222222222222";

let db: ReturnType<typeof fakeD1>;
const ctx = () => ({ waitUntil: () => {}, passThroughOnException: () => {} }) as unknown as ExecutionContext;
const env = (o: Partial<Env> = {}): Env => ({ DB: db as any, ACCESS_TEAM_DOMAIN: "", ACCESS_AUD: "", ALLOWED_EMAILS: "", DEV_SKIP_ACCESS: "1", ...o }) as Env;
const call = (path: string, init: RequestInit = {}, e = env()) => worker.fetch(new Request(`https://p.workers.dev${path}`, init), e, ctx());
const send = (method: string, body: unknown, headers: Record<string, string> = {}) => ({
  method,
  headers: { "Content-Type": "application/json", ...headers },
  body: JSON.stringify(body),
});
const backup = (extra: Record<string, unknown> = {}) => ({
  kind: BACKUP_KIND,
  version: 1,
  areas: [{ id: AREA, name: "ᴡᴏʀᴋ" }],
  folders: [{ id: FOLDER_ID, name: "포트폴리오", goal: "", areaId: AREA, parentId: null, start: "2026-12-01", end: "2027-03-01", habits: false }],
  tasks: [{ id: TASK_ID, name: "계량 1주", createdAt: "2026-12-20", state: null, now: false, deadline: "2026-12-30", firstDeadline: null, completedAt: null, size: "s", folderId: FOLDER_ID, areaId: null, parentId: null }],
  days: [],
  periods: [],
  memos: [],
  ...extra,
});
const seed = async () => expect((await call("/api/import", send("POST", backup()))).status).toBe(201);

describe("API (D1)", () => {
  beforeEach(() => {
    db = fakeD1();
    resetSchemaCache();
  });

  it("Access 설정이 없으면 막아요", async () => {
    expect((await call("/api/snapshot", {}, env({ DEV_SKIP_ACCESS: undefined }))).status).toBe(503);
  });

  it("D1이 연결 안 됐으면 알려 줘요", async () => {
    const res = await call("/api/snapshot", {}, env({ DB: undefined as any }));
    expect(res.status).toBe(503);
    expect((await res.json<any>()).error).toContain("D1");
  });

  it("처음 열면 표를 만들고, 빈 묶음과 이번 기간 회고 줄을 줘요", async () => {
    const s = await (await call("/api/snapshot")).json<any>();
    expect(s.version).toBe(4);
    expect(s.tasks).toEqual([]);
    expect(s.periods.map((p: any) => p.kind).sort()).toEqual(["month", "quarter", "week", "year"]);
    expect(s.history).toHaveLength(1);
    // 다시 열어도 기간 줄과 하루 기록이 늘지 않아요.
    const again = await (await call("/api/snapshot")).json<any>();
    expect(again.periods).toHaveLength(4);
    expect(again.history).toHaveLength(1);
  });

  it("가져오기: 빈 DB엔 넣고, 데이터가 있으면 덮어쓰기를 골라야 해요", async () => {
    await seed();
    const s = await (await call("/api/snapshot")).json<any>();
    expect(s.folders[0]).toMatchObject({ id: FOLDER_ID, name: "포트폴리오", areaId: AREA });
    expect(s.tasks[0]).toMatchObject({ id: TASK_ID, size: "s", deadline: "2026-12-30" });
    expect((await call("/api/import", send("POST", backup()))).status).toBe(409);
    expect((await call("/api/import", send("POST", { ...backup({ tasks: [] }), replace: true }))).status).toBe(201);
    expect((await (await call("/api/snapshot")).json<any>()).tasks).toEqual([]);
    expect((await call("/api/import", send("POST", { kind: "다른 파일" }))).status).toBe(400);
  });

  it("백업 받기는 가져오기로 그대로 돌아와요", async () => {
    await seed();
    await call(`/api/tasks/${TASK_ID}`, send("PATCH", { state: "완료" }));
    const res = await call("/api/export");
    expect(res.headers.get("Content-Disposition")).toContain("hangeoreum-backup-");
    const file = await res.json<any>();
    expect(file.kind).toBe(BACKUP_KIND);
    db = fakeD1();
    resetSchemaCache();
    expect((await call("/api/import", send("POST", file))).status).toBe(201);
    const s = await (await call("/api/snapshot")).json<any>();
    expect(s.tasks[0]).toMatchObject({ state: "완료", completedAt: today });
  });

  it("완료로 바꾸면 상태와 완료일을 같이 써요", async () => {
    await seed();
    const { task } = await (await call(`/api/tasks/${TASK_ID}`, send("PATCH", { state: "완료" }))).json<any>();
    expect(task).toMatchObject({ completedAt: today, state: "완료", now: false });
    const back = await (await call(`/api/tasks/${TASK_ID}`, send("PATCH", { done: false }))).json<any>();
    expect(back.task).toMatchObject({ completedAt: null, state: "할 일" });
  });

  it("마감을 처음 바꾸면 원래 마감을 처음 마감 칸에 남겨요", async () => {
    await seed();
    const { task } = await (await call(`/api/tasks/${TASK_ID}`, send("PATCH", { deadline: "2027-01-05" }))).json<any>();
    expect(task).toMatchObject({ deadline: "2027-01-05", firstDeadline: "2026-12-30" });
  });

  it("틀린 값·모르는 폴더·모르는 할 일·다른 사이트 요청은 막아요", async () => {
    await seed();
    expect((await call(`/api/tasks/${TASK_ID}`, send("PATCH", { state: "아무거나" }))).status).toBe(400);
    expect((await call(`/api/tasks/${TASK_ID}`, send("PATCH", { folderId: "33333333-3333-3333-3333-333333333333" }))).status).toBe(400);
    expect((await call("/api/tasks/33333333-3333-3333-3333-333333333333", send("PATCH", { done: true }))).status).toBe(404);
    expect((await call(`/api/tasks/${TASK_ID}`, send("PATCH", { done: true }, { Origin: "https://evil.example" }))).status).toBe(403);
  });

  it("새 할 일을 만들어요", async () => {
    await seed();
    const res = await call("/api/tasks", send("POST", { name: "새 일", folderId: FOLDER_ID, deadline: "2027-01-02", now: true }));
    expect(res.status).toBe(201);
    const { task } = await res.json<any>();
    expect(task).toMatchObject({ name: "새 일", folderId: FOLDER_ID, deadline: "2027-01-02", firstDeadline: "2027-01-02", now: true, createdAt: today });
    expect((await (await call("/api/snapshot")).json<any>()).tasks).toHaveLength(2);
  });

  it("붙여넣기: 규칙으로 못 정한 줄만 AI에 묻고, 폴더 이름을 id로 바꿔요", async () => {
    await seed();
    const run = vi.fn(async () => ({ response: '[{"i":1,"kind":"task","folder":"포트폴리오"}]' }));
    const body = await (await call("/api/capture/classify", send("POST", { text: "- 다 정해진 줄 #포트폴리오\n빨간 칸" }), env({ AI: { run } }))).json<any>();
    expect(body.ai).toBe("used");
    expect(body.items.map((i: any) => [i.kind, i.folderId, i.source])).toEqual([
      ["task", FOLDER_ID, "rule"],
      ["task", FOLDER_ID, "ai"],
    ]);
    expect(JSON.stringify((run.mock.calls[0] as any)[1])).not.toContain("다 정해진 줄");
  });

  it("붙여넣기 넣기: 할 일은 보관함 상태로, 메모는 메모로", async () => {
    await seed();
    const res = await call(
      "/api/capture/commit",
      send("POST", {
        items: [
          { text: "자료 찾기", kind: "task", folderId: FOLDER_ID },
          { text: "생각 하나", kind: "memo", folderId: null },
        ],
      }),
    );
    expect(res.status).toBe(201);
    const s = await (await call("/api/snapshot")).json<any>();
    expect(s.tasks.find((t: any) => t.name === "자료 찾기")).toMatchObject({ state: "보관함", folderId: FOLDER_ID });
    expect(s.memos[0]).toMatchObject({ name: "생각 하나", type: "아이디어" });
    const memoId = s.memos[0].id;
    expect((await call(`/api/memos/${memoId}`, send("PATCH", { done: true }))).status).toBe(200);
    expect((await (await call("/api/snapshot")).json<any>()).memos).toEqual([]);
  });

  it("습관 체크: 오늘 회고 줄을 만들고, 습관 폴더에 점수용 할 일을 만들었다 지워요", async () => {
    const on = await (await call("/api/review/today", send("PATCH", { habits: { water: true } }))).json<any>();
    expect(on.review).toMatchObject({ date: today, habits: { water: true, read: false } });
    expect(on.tasks).toHaveLength(1);
    expect(on.tasks[0]).toMatchObject({ folderId: HABIT_FOLDERS.water, completedAt: today, state: "완료" });
    // 두 번 눌러도 하나만 있어요.
    await call("/api/review/today", send("PATCH", { habits: { water: true } }));
    const off = await (await call("/api/review/today", send("PATCH", { habits: { water: false } }))).json<any>();
    expect(off.review.habits.water).toBe(false);
    expect(off.tasks).toEqual([]);
    expect((await (await call("/api/snapshot")).json<any>()).tasks).toEqual([]);
  });

  it("오늘 에너지·세 줄을 쓰고, 틀린 값은 막아요", async () => {
    expect((await call("/api/review/today", send("PATCH", { energy: "졸림" }))).status).toBe(400);
    const { review } = await (await call("/api/review/today", send("PATCH", { energy: "저전력", keep: "물 잘 마심" }))).json<any>();
    expect(review).toMatchObject({ energy: "저전력", keep: "물 잘 마심" });
    const s = await (await call("/api/snapshot")).json<any>();
    expect(s.days.find((d: any) => d.date === today).energy).toBe("저전력");
  });

  it("주간 회고: 세 줄·만족도·다 썼음을 쓰고, 틀린 값은 막아요", async () => {
    const s = await (await call("/api/snapshot")).json<any>();
    const week = s.periods.find((p: any) => p.kind === "week");
    expect((await call(`/api/reviews/${week.id}`, send("PATCH", { score: 11 }))).status).toBe(400);
    const { review } = await (await call(`/api/reviews/${week.id}`, send("PATCH", { keep: "좋았던 것", score: 8, done: true }))).json<any>();
    expect(review).toMatchObject({ keep: "좋았던 것", score: 8, done: true });
  });

  it("폴더를 만들고 고쳐요", async () => {
    await seed();
    const res = await call("/api/folders", send("POST", { name: "새 프로젝트", areaId: AREA, start: "2027-01-01", end: "2027-02-01" }));
    expect(res.status).toBe(201);
    const { folder } = await res.json<any>();
    expect(folder).toMatchObject({ name: "새 프로젝트", areaId: AREA, start: "2027-01-01" });
    const patched = await (await call(`/api/folders/${folder.id}`, send("PATCH", { goal: "첫 영상", parentId: FOLDER_ID }))).json<any>();
    expect(patched.folder).toMatchObject({ goal: "첫 영상", parentId: FOLDER_ID });
    expect((await call(`/api/folders/${folder.id}`, send("PATCH", { start: "2027-01-15" }))).status).toBe(200);
    expect((await call(`/api/folders/${folder.id}`, send("PATCH", { start: "2027-03-01" }))).status).toBe(400);
    expect((await call(`/api/folders/${folder.id}`, send("PATCH", { end: "2026-01-01" }))).status).toBe(400);
    expect((await call(`/api/folders/${folder.id}`, send("PATCH", { parentId: folder.id }))).status).toBe(400);
    expect((await call("/api/folders", send("POST", { name: "x", areaId: "없는-분야" }))).status).toBe(400);
  });
});

describe("집중 타이머", () => {
  beforeEach(() => {
    db = fakeD1();
    resetSchemaCache();
  });
  it("끝난 집중을 남기고, 묶음·백업에 실어요", async () => {
    await seed();
    const r = await call("/api/focus", send("POST", { taskId: TASK_ID, minutes: 25 }));
    expect(r.status).toBe(201);
    expect(((await r.json()) as any).focus).toMatchObject({ taskId: TASK_ID, date: today, minutes: 25 });
    expect((await call("/api/focus", send("POST", { minutes: 0 }))).status).toBe(400);
    expect((await call("/api/focus", send("POST", { taskId: "nope", minutes: 5 }))).status).toBe(400);
    const s: any = await (await call("/api/snapshot")).json();
    expect(s.focus).toHaveLength(1);
    const ex: any = await (await call("/api/export")).json();
    expect(ex.focus).toHaveLength(1);
    expect((await call("/api/import", send("POST", { ...ex, replace: true }))).status).toBe(201);
    expect(((await (await call("/api/snapshot")).json()) as any).focus).toHaveLength(1);
  });
});

describe("AI 구슬", () => {
  beforeEach(() => {
    db = fakeD1();
    resetSchemaCache();
  });
  it("플래너를 같이 보내 답만 받고, 아무것도 바꾸지 않아요", async () => {
    await seed();
    let sent = "";
    const AI = { run: vi.fn(async (_m: string, o: any) => ((sent = o.messages[0].content), { response: "1. 계량 1주부터 해요." })) };
    const r = await call("/api/ai/ask", send("POST", { mode: "today" }), env({ AI } as any));
    expect(r.status).toBe(200);
    expect(((await r.json()) as any).answer).toContain("계량");
    expect(sent).toContain("계량 1주");
    expect(sent).toContain("따르지 않는다");
    expect((await call("/api/ai/ask", send("POST", { mode: "split" }), env({ AI } as any))).status).toBe(400);
    expect((await call("/api/ai/ask", send("POST", { mode: "today" }))).status).toBe(503);
    const fail = { run: vi.fn(async () => Promise.reject(new Error("limit"))) };
    expect((await call("/api/ai/ask", send("POST", { mode: "free", question: "뭐 해?" }), env({ AI: fail } as any))).status).toBe(502);
  });
});

describe("회고 기간", () => {
  it("ISO 주 번호와 이번 기간", () => {
    expect(isoWeek("2026-12-27")).toEqual({ year: 2026, week: 52 });
    expect(isoWeek("2027-01-01")).toEqual({ year: 2026, week: 53 });
    expect(isoWeek("2027-01-04")).toEqual({ year: 2027, week: 1 });
    const p = currentPeriods("2026-12-27");
    expect(p).toEqual([
      { kind: "week", name: "2026-W52", start: "2026-12-21", end: "2026-12-27" },
      { kind: "month", name: "2026-12", start: "2026-12-01", end: "2026-12-31" },
      { kind: "quarter", name: "2026 Q4", start: "2026-10-01", end: "2026-12-31" },
      { kind: "year", name: "2026", start: "2026-01-01", end: "2026-12-31" },
    ]);
    expect(currentPeriods("2027-02-10")[1]).toEqual({ kind: "month", name: "2027-02", start: "2027-02-01", end: "2027-02-28" });
  });
});
