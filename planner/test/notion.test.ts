import { describe, expect, it } from "vitest";
import { Notion, NotionError } from "../src/notion";

function fakeClock() {
  let t = 1_000_000;
  const sleeps: number[] = [];
  return { now: () => t, sleep: async (ms: number) => { sleeps.push(ms); t += ms; }, sleeps, sends: [] as number[] };
}

describe("Notion 호출기", () => {
  it("요청 사이를 350ms 이상 띄워요", async () => {
    const c = fakeClock();
    const n = new Notion({
      token: "x",
      now: c.now,
      sleep: c.sleep,
      fetch: (async () => { c.sends.push(c.now()); return new Response("{}", { status: 200 }); }) as any,
    });
    await Promise.all([n.request("GET", "/a"), n.request("GET", "/b"), n.request("GET", "/c")]);
    expect(c.sends).toHaveLength(3);
    expect(c.sends[1] - c.sends[0]).toBeGreaterThanOrEqual(350);
    expect(c.sends[2] - c.sends[1]).toBeGreaterThanOrEqual(350);
  });

  it("429면 Retry-After 만큼 쉬고 다시 보내요", async () => {
    const c = fakeClock();
    let i = 0;
    const n = new Notion({
      token: "x",
      now: c.now,
      sleep: c.sleep,
      fetch: (async () => (i++ === 0 ? new Response("{}", { status: 429, headers: { "Retry-After": "2" } }) : new Response('{"ok":1}'))) as any,
    });
    expect(await n.request("GET", "/a")).toEqual({ ok: 1 });
    expect(c.sleeps).toContain(2000);
    expect(n.calls).toBe(2);
  });

  it("고칠 수 없는 오류는 바로 알려요", async () => {
    const c = fakeClock();
    const n = new Notion({
      token: "x",
      now: c.now,
      sleep: c.sleep,
      fetch: (async () => new Response('{"code":"object_not_found","message":"nope"}', { status: 404 })) as any,
    });
    await expect(n.request("GET", "/a")).rejects.toBeInstanceOf(NotionError);
    // 실패한 뒤에도 다음 요청은 정상으로 나가요
    expect(n.calls).toBe(1);
  });

  it("다음 쪽이 있으면 끝까지 읽어요", async () => {
    const c = fakeClock();
    const pages = [{ results: [1, 2], has_more: true, next_cursor: "c2" }, { results: [3], has_more: false, next_cursor: null }];
    const bodies: any[] = [];
    const n = new Notion({
      token: "x",
      now: c.now,
      sleep: c.sleep,
      fetch: (async (_u: string, init: any) => { bodies.push(JSON.parse(init.body)); return new Response(JSON.stringify(pages.shift())); }) as any,
    });
    expect(await n.queryAll("ds")).toEqual([1, 2, 3]);
    expect(bodies[1].start_cursor).toBe("c2");
  });
});
