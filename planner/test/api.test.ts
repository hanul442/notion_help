import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../src/index";
import type { Env } from "../src/env";
import { DS, P } from "../src/schema";
import { KEY } from "../src/cache";
import { areaPage, dayReviewPage, folderPage, taskPage } from "./fixtures";
import { localDay } from "../src/dates";

class FakeKV {
  m = new Map<string, string>();
  async get(k: string, type?: string) {
    const v = this.m.get(k);
    return v === undefined ? null : type === "json" ? JSON.parse(v) : v;
  }
  async put(k: string, v: string) { this.m.set(k, v); }
  async delete(k: string) { this.m.delete(k); }
}

const today = localDay(new Date());
const TASK_ID = "11111111-1111-1111-1111-111111111111";
const FOLDER_ID = "22222222-2222-2222-2222-222222222222";
let notionCalls: { method: string; path: string; body: any }[] = [];

function notionFetch() {
  return vi.fn(async (url: string, init: any) => {
    const path = url.replace("https://api.notion.com/v1", "");
    const body = init.body ? JSON.parse(init.body) : undefined;
    notionCalls.push({ method: init.method, path, body });
    const page = (results: unknown[]) => new Response(JSON.stringify({ results, has_more: false, next_cursor: null }));
    if (path === `/data_sources/${DS.area}/query`) return page([areaPage("a1", "ᴡᴏʀᴋ")]);
    if (path === `/data_sources/${DS.folder}/query`) return page([folderPage(FOLDER_ID, { name: "졸업 준비" })]);
    if (path === `/data_sources/${DS.tasks}/query`) return page([taskPage(TASK_ID, { name: "계량 1주", folder: FOLDER_ID })]);
    if (path === `/data_sources/${DS.review}/query`) return page([dayReviewPage("r1", today)]);
    if (init.method === "PATCH" && path === `/pages/${TASK_ID}`) {
      const done = body.properties[P.tasks.completedAt]?.date?.start ?? null;
      return new Response(JSON.stringify(taskPage(TASK_ID, { name: "계량 1주", folder: FOLDER_ID, done })));
    }
    return new Response('{"code":"object_not_found"}', { status: 404 });
  });
}

const ctx = () => ({ waitUntil: () => {}, passThroughOnException: () => {} }) as unknown as ExecutionContext;
let kv: FakeKV;
const env = (o: Partial<Env> = {}): Env =>
  ({ CACHE: kv as any, NOTION_TOKEN: "secret", ACCESS_TEAM_DOMAIN: "", ACCESS_AUD: "", ALLOWED_EMAILS: "", DEV_SKIP_ACCESS: "1", ...o }) as Env;
const call = (path: string, init: RequestInit = {}, e = env()) => worker.fetch(new Request(`https://p.workers.dev${path}`, init), e, ctx());
const patch = (path: string, body: unknown, headers: Record<string, string> = {}) => ({
  method: "PATCH",
  headers: { "Content-Type": "application/json", ...headers },
  body: JSON.stringify(body),
});

describe("API", () => {
  beforeEach(() => {
    kv = new FakeKV();
    notionCalls = [];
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
    expect(first.tasks).toHaveLength(1);
    expect(first.progress[0]).toMatchObject({ folderId: FOLDER_ID, done: 0, total: 1 });
    expect(first.today_review.id).toBe("r1");
    const n = notionCalls.length;
    expect(n).toBe(4);
    await call("/api/snapshot");
    expect(notionCalls.length).toBe(n);
  });

  it("할 일을 끝내면 노션에 쓰고 캐시 진행률도 바로 바꿔요", async () => {
    await call("/api/snapshot");
    const res = await call(`/api/tasks/${TASK_ID}`, patch("", { done: true }));
    expect(res.status).toBe(200);
    const sent = notionCalls.find((c) => c.method === "PATCH")!;
    expect(sent.body.properties[P.tasks.completedAt].date.start).toBe(today);
    const cached = JSON.parse(kv.m.get(KEY)!);
    expect(cached.progress[0]).toMatchObject({ done: 1, total: 1, pct: 1 });
  });

  it("앱이 모르는 페이지는 고치지 않아요", async () => {
    await call("/api/snapshot");
    const res = await call("/api/tasks/33333333-3333-3333-3333-333333333333", patch("", { done: true }));
    expect(res.status).toBe(404);
    expect(notionCalls.some((c) => c.method === "PATCH")).toBe(false);
  });

  it("다른 사이트에서 온 쓰기 요청은 막아요", async () => {
    await call("/api/snapshot");
    const res = await call(`/api/tasks/${TASK_ID}`, patch("", { done: true }, { Origin: "https://evil.example" }));
    expect(res.status).toBe(403);
  });

  it("오늘 회고의 습관 체크를 노션에 써요", async () => {
    await call("/api/snapshot");
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: any) => {
      notionCalls.push({ method: init.method, path: url, body: JSON.parse(init.body) });
      return new Response(JSON.stringify(dayReviewPage("r1", today, { water: true })));
    }));
    const res = await call("/api/review/today", patch("", { habits: { water: true, nope: true } }));
    expect(res.status).toBe(200);
    const props = notionCalls.at(-1)!.body.properties;
    expect(Object.keys(props)).toEqual(["ᴡᴀᴛᴇʀ"]);
    expect(JSON.parse(kv.m.get(KEY)!).today_review.habits.water).toBe(true);
  });
});
