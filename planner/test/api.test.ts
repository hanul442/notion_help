import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../src/index";
import type { Env } from "../src/env";
import { DS, HABIT_FOLDERS, P, PERIOD_DAY } from "../src/schema";
import { timing } from "../src/api";
import { HISTORY_KEY, KEY } from "../src/cache";
import { areaPage, dayReviewPage, folderPage, memoPage, taskPage } from "./fixtures";
import { localDay } from "../shared/dates";

class FakeKV {
  m = new Map<string, string>();
  puts = 0;
  async get(k: string, type?: string) {
    const v = this.m.get(k);
    return v === undefined ? null : type === "json" ? JSON.parse(v) : v;
  }
  async put(k: string, v: string) {
    this.puts++;
    this.m.set(k, v);
  }
  async delete(k: string) {
    this.m.delete(k);
  }
}

const today = localDay(new Date());
const TASK_ID = "11111111-1111-1111-1111-111111111111";
const FOLDER_ID = "22222222-2222-2222-2222-222222222222";
const MEMO_ID = "44444444-4444-4444-4444-444444444444";
let notionCalls: { method: string; path: string; body: any }[] = [];
let created = 0;
let noTodayReview = false;
let periodPage: any = null;

function notionFetch() {
  return vi.fn(async (url: string, init: any) => {
    const path = url.replace("https://api.notion.com/v1", "");
    const body = init.body ? JSON.parse(init.body) : undefined;
    notionCalls.push({ method: init.method, path, body });
    const page = (results: unknown[]) => new Response(JSON.stringify({ results, has_more: false, next_cursor: null }));
    if (path === `/data_sources/${DS.area}/query`) return page([areaPage("a1", "ᴡᴏʀᴋ")]);
    if (path === `/data_sources/${DS.folder}/query`) return page([folderPage(FOLDER_ID, { name: "포트폴리오" })]);
    if (path === `/data_sources/${DS.tasks}/query`) return page([taskPage(TASK_ID, { name: "계량 1주", folder: FOLDER_ID, deadline: "2026-12-30" })]);
    if (path === `/data_sources/${DS.review}/query`) {
      const wantsDay = JSON.stringify(body?.filter ?? {}).includes('"equals":"' + PERIOD_DAY + '"');
      if (!wantsDay) return page(periodPage ? [periodPage] : []);
      return page(noTodayReview ? [] : [dayReviewPage("r1", today)]);
    }
    if (init.method === "PATCH" && path === "/pages/r1") return new Response(JSON.stringify(dayReviewPage("r1", today, { water: !!body.properties?.["ᴡᴀᴛᴇʀ"]?.checkbox })));
    if (init.method === "PATCH" && path === "/pages/rnew") return new Response(JSON.stringify(dayReviewPage("rnew", today, { water: !!body.properties?.["ᴡᴀᴛᴇʀ"]?.checkbox })));
    if (init.method === "PATCH" && periodPage && path === `/pages/${periodPage.id}`) {
      const pr = { ...periodPage.properties, ...body.properties };
      if (body.properties[P.review.score]) pr[P.review.score] = { type: "number", number: body.properties[P.review.score].number };
      return new Response(JSON.stringify({ ...periodPage, properties: pr }));
    }
    if (init.method === "POST" && path === "/pages" && body.parent.data_source_id === DS.review) return new Response(JSON.stringify(dayReviewPage("rnew", today)));
    if (init.method === "PATCH" && body?.in_trash) return new Response(JSON.stringify({ id: path.slice(7), in_trash: true }));
    if (path === `/data_sources/${DS.memo}/query`) return page([memoPage(MEMO_ID, "그래프 아이디어")]);
    if (path === `/data_sources/${DS.content}/query`)
      return page([{ id: "c1", object: "page", created_time: `${today}T00:00:00.000Z`, properties: { [P.content.upload]: { type: "date", date: { start: today } }, [P.content.area]: { type: "relation", relation: [{ id: "a1" }] } } }]);
    if (init.method === "PATCH" && path === `/pages/${TASK_ID}`) {
      const pr = body.properties;
      return new Response(
        JSON.stringify(
          taskPage(TASK_ID, {
            name: "계량 1주",
            folder: FOLDER_ID,
            done: pr[P.tasks.completedAt]?.date?.start ?? null,
            state: pr[P.tasks.state]?.select?.name ?? null,
            deadline: pr[P.tasks.deadline]?.date?.start ?? "2026-12-30",
            first: pr[P.tasks.firstDeadline]?.date?.start ?? null,
          }),
        ),
      );
    }
    if (init.method === "POST" && path === "/pages") {
      created++;
      const id = `55555555-5555-5555-5555-55555555555${created}`;
      if (body.parent.data_source_id === DS.memo) return new Response(JSON.stringify(memoPage(id, body.properties[P.memo.name].title[0].text.content)));
      return new Response(JSON.stringify(taskPage(id, { name: body.properties[P.tasks.name].title[0].text.content, state: body.properties[P.tasks.state]?.select?.name, folder: body.properties[P.tasks.folder]?.relation?.[0]?.id, done: body.properties[P.tasks.completedAt]?.date?.start ?? null })));
    }
    return new Response('{"code":"object_not_found"}', { status: 404 });
  });
}

const ctx = () => ({ waitUntil: () => {}, passThroughOnException: () => {} }) as unknown as ExecutionContext;
let kv: FakeKV;
const env = (o: Partial<Env> = {}): Env =>
  ({ CACHE: kv as any, NOTION_TOKEN: "secret", ACCESS_TEAM_DOMAIN: "", ACCESS_AUD: "", ALLOWED_EMAILS: "", DEV_SKIP_ACCESS: "1", ...o }) as Env;
const call = (path: string, init: RequestInit = {}, e = env()) => worker.fetch(new Request(`https://p.workers.dev${path}`, init), e, ctx());
const send = (method: string, body: unknown, headers: Record<string, string> = {}) => ({
  method,
  headers: { "Content-Type": "application/json", ...headers },
  body: JSON.stringify(body),
});

describe("API", () => {
  beforeEach(() => {
    kv = new FakeKV();
    notionCalls = [];
    created = 0;
    noTodayReview = false;
    periodPage = null;
    timing.wait = async () => {};
    vi.stubGlobal("fetch", notionFetch());
  });
  afterEach(() => vi.unstubAllGlobals());

  it("Access 설정이 없으면 노션을 부르지 않고 막아요", async () => {
    const res = await call("/api/snapshot", {}, env({ DEV_SKIP_ACCESS: undefined }));
    expect(res.status).toBe(503);
    expect(notionCalls).toHaveLength(0);
  });

  it("처음엔 노션에서 읽어 묶고, 다음엔 캐시에서 바로 줘요", async () => {
    const first = await (await call("/api/snapshot")).json<any>();
    expect(first.version).toBe(4);
    expect(first.uploads).toEqual([{ id: "c1", date: today, areaIds: ["a1"] }]);
    expect(first.tasks).toHaveLength(1);
    expect(first.memos[0].name).toBe("그래프 아이디어");
    expect(first.days[0].id).toBe("r1");
    expect(first.history).toHaveLength(1);
    expect(first.history[0].scores).toEqual({ a1: 40 });
    expect(notionCalls).toHaveLength(7);
    await call("/api/snapshot");
    expect(notionCalls).toHaveLength(7);
  });

  it("상태별 개수 기록은 같은 날 다시 읽어도 KV에 한 번만 써요", async () => {
    await call("/api/refresh", { method: "POST" });
    await call("/api/refresh", { method: "POST" });
    expect(JSON.parse(kv.m.get(HISTORY_KEY)!)).toHaveLength(1);
  });

  it("완료로 바꾸면 상태와 완료일을 같이 쓰고, 캐시도 바로 바꿔요", async () => {
    await call("/api/snapshot");
    const res = await call(`/api/tasks/${TASK_ID}`, send("PATCH", { state: "완료" }));
    expect(res.status).toBe(200);
    const props = notionCalls.find((c) => c.method === "PATCH")!.body.properties;
    expect(props[P.tasks.state].select.name).toBe("완료");
    expect(props[P.tasks.completedAt].date.start).toBe(today);
    const cached = JSON.parse(kv.m.get(KEY)!);
    expect(cached.tasks[0]).toMatchObject({ completedAt: today, state: "완료" });
  });

  it("마감을 처음 바꾸면 원래 마감을 처음 마감 칸에 남겨요", async () => {
    await call("/api/snapshot");
    await call(`/api/tasks/${TASK_ID}`, send("PATCH", { deadline: "2027-01-05" }));
    const props = notionCalls.find((c) => c.method === "PATCH")!.body.properties;
    expect(props[P.tasks.firstDeadline].date.start).toBe("2026-12-30");
  });

  it("틀린 상태 값과 모르는 폴더는 막아요", async () => {
    await call("/api/snapshot");
    expect((await call(`/api/tasks/${TASK_ID}`, send("PATCH", { state: "아무거나" }))).status).toBe(400);
    expect((await call(`/api/tasks/${TASK_ID}`, send("PATCH", { folderId: "33333333-3333-3333-3333-333333333333" }))).status).toBe(400);
  });

  it("앱이 모르는 페이지는 고치지 않아요", async () => {
    await call("/api/snapshot");
    const res = await call("/api/tasks/33333333-3333-3333-3333-333333333333", send("PATCH", { done: true }));
    expect(res.status).toBe(404);
    expect(notionCalls.some((c) => c.method === "PATCH")).toBe(false);
  });

  it("다른 사이트에서 온 쓰기 요청은 막아요", async () => {
    await call("/api/snapshot");
    const res = await call(`/api/tasks/${TASK_ID}`, send("PATCH", { done: true }, { Origin: "https://evil.example" }));
    expect(res.status).toBe(403);
  });

  it("붙여넣기: 규칙으로 못 정한 줄만 AI에 묻고, 폴더 이름을 id로 바꿔요", async () => {
    await call("/api/snapshot");
    const run = vi.fn(async () => ({ response: '[{"i":1,"kind":"task","folder":"포트폴리오"}]' }));
    const res = await call("/api/capture/classify", send("POST", { text: "- 다 정해진 줄 #포트폴리오\n빨간 칸" }), env({ AI: { run } }));
    const body = await res.json<any>();
    expect(body.ai).toBe("used");
    expect(body.items.map((i: any) => [i.kind, i.folderId, i.source])).toEqual([
      ["task", FOLDER_ID, "rule"],
      ["task", FOLDER_ID, "ai"],
    ]);
    // 규칙으로 할 일·폴더가 다 정해진 줄은 AI에 보내지 않아요.
    expect(JSON.stringify((run.mock.calls[0] as any)[1])).not.toContain("다 정해진 줄");
  });

  it("붙여넣기: AI가 실패하면(무료 한도 등) 규칙으로만 나눠요", async () => {
    await call("/api/snapshot");
    const run = vi.fn(async () => {
      throw new Error("4006: daily free allocation exceeded");
    });
    const body = await (await call("/api/capture/classify", send("POST", { text: "홍콩 일정" }), env({ AI: { run } }))).json<any>();
    expect(body.ai).toBe("failed");
    expect(body.items[0]).toMatchObject({ kind: "task", source: "none" });
  });

  it("붙여넣기 넣기: 할 일은 보관함 상태로, 메모는 메모 DB로", async () => {
    await call("/api/snapshot");
    const res = await call(
      "/api/capture/commit",
      send("POST", {
        items: [
          { text: "빨간 칸 채우기", kind: "task", folderId: FOLDER_ID },
          { text: "그래프 생각", kind: "memo", folderId: null },
        ],
      }),
    );
    expect(res.status).toBe(201);
    const posts = notionCalls.filter((c) => c.method === "POST" && c.path === "/pages");
    expect(posts[0].body.properties[P.tasks.state].select.name).toBe("보관함");
    expect(posts[1].body.parent.data_source_id).toBe(DS.memo);
    const cached = JSON.parse(kv.m.get(KEY)!);
    expect(cached.tasks).toHaveLength(2);
    expect(cached.memos).toHaveLength(2);
  });

  it("오늘 회고의 습관 체크를 노션에 쓰고, 습관 폴더에 점수용 할 일을 만들었다 지워요", async () => {
    await call("/api/snapshot");
    notionCalls = [];
    const on = await (await call("/api/review/today", send("PATCH", { habits: { water: true, nope: true } }))).json<any>();
    const review = notionCalls.find((c) => c.path === "/pages/r1")!;
    expect(Object.keys(review.body.properties)).toEqual(["ᴡᴀᴛᴇʀ"]);
    const made = notionCalls.find((c) => c.method === "POST" && c.path === "/pages")!;
    expect(made.body.properties[P.tasks.folder].relation[0].id).toBe(HABIT_FOLDERS.water);
    expect(made.body.properties[P.tasks.completedAt].date.start).toBe(today);
    expect(on.tasks).toHaveLength(1);
    const cached = JSON.parse(kv.m.get(KEY)!);
    expect(cached.days[0].habits.water).toBe(true);
    expect(cached.tasks.filter((t: any) => t.folderId === HABIT_FOLDERS.water)).toHaveLength(1);

    // 다시 체크해도 두 번 만들지 않아요
    notionCalls = [];
    await call("/api/review/today", send("PATCH", { habits: { water: true } }));
    expect(notionCalls.some((c) => c.method === "POST" && c.path === "/pages")).toBe(false);

    // 끄면 그 할 일을 휴지통으로
    notionCalls = [];
    const off = await (await call("/api/review/today", send("PATCH", { habits: { water: false } }))).json<any>();
    expect(notionCalls.some((c) => c.body?.in_trash === true)).toBe(true);
    expect(off.tasks).toHaveLength(0);
    expect(JSON.parse(kv.m.get(KEY)!).tasks.filter((t: any) => t.folderId === HABIT_FOLDERS.water)).toHaveLength(0);
  });

  it("오늘 에너지를 쓰고, 틀린 값은 막아요", async () => {
    await call("/api/snapshot");
    expect((await call("/api/review/today", send("PATCH", { energy: "졸림" }))).status).toBe(400);
    notionCalls = [];
    expect((await call("/api/review/today", send("PATCH", { energy: "저전력" }))).status).toBe(200);
    expect(notionCalls.find((c) => c.path === "/pages/r1")!.body.properties["ᴇɴᴇʀɢʏ"]).toEqual({ select: { name: "저전력" } });
  });

  it("오늘 회고 페이지가 없으면 매일 회고 템플릿으로 만들고 써요", async () => {
    noTodayReview = true;
    await call("/api/snapshot");
    notionCalls = [];
    const res = await call("/api/review/today", send("PATCH", { keep: "잘함" }));
    expect(res.status).toBe(200);
    const create = notionCalls.find((c) => c.method === "POST" && c.path === "/pages")!;
    expect(create.body.parent.data_source_id).toBe(DS.review);
    expect(create.body.template.type).toBe("template_id");
    expect(create.body.properties[P.review.period].select.name).toBe(PERIOD_DAY);
    expect(create.body.properties[P.review.date].date.start).toBe(today);
    expect(JSON.parse(kv.m.get(KEY)!).days.some((d: any) => d.id === "rnew")).toBe(true);
  });

  it("주간 회고: 세 줄·만족도·다 썼음을 쓰고, 틀린 값은 막아요", async () => {
    periodPage = {
      id: "66666666-6666-6666-6666-666666666666",
      created_time: `${today}T00:00:00.000Z`,
      properties: {
        [P.review.name]: { type: "title", title: [{ plain_text: "2026-W52" }] },
        [P.review.period]: { type: "select", select: { name: "ᴡᴇᴇᴋ" } },
        [P.review.date]: { type: "date", date: { start: "2026-12-21", end: "2026-12-27" } },
        [P.review.score]: { type: "number", number: null },
        [P.review.done]: { type: "checkbox", checkbox: false },
      },
    };
    const snap = await (await call("/api/snapshot")).json<any>();
    expect(snap.periods).toEqual([expect.objectContaining({ kind: "week", start: "2026-12-21", end: "2026-12-27", score: null })]);
    const id = periodPage.id;
    expect((await call(`/api/reviews/${id}`, send("PATCH", { score: 11 }))).status).toBe(400);
    const r = await (await call(`/api/reviews/${id}`, send("PATCH", { score: 8, keep: "운동 3번" }))).json<any>();
    expect(r.review.score).toBe(8);
    expect(JSON.parse(kv.m.get(KEY)!).periods[0].score).toBe(8);
    expect((await call("/api/reviews/77777777-7777-7777-7777-777777777777", send("PATCH", { done: true }))).status).toBe(404);
  });
});
