import { describe, expect, it } from "vitest";
import { computeProgress, toTask, toDayReview } from "../src/snapshot";
import { dayReviewPage, taskPage } from "./fixtures";
import type { Folder, Task } from "../src/snapshot";

const F = (id: string, o: Partial<Folder> = {}): Folder => ({ id, name: id, goal: "", areaId: null, parentId: null, start: null, end: null, habits: false, ...o });
const T = (id: string, o: Partial<Task> = {}): Task => ({ id, name: id, now: false, deadline: null, completedAt: null, size: null, folderId: null, areaId: null, parentId: null, ...o });

describe("toTask", () => {
  it("노션 페이지를 평범한 할 일로 바꿔요", () => {
    const t = toTask(taskPage("t1", { name: "책 읽기", folder: "f1", done: "2026-12-24T16:30:00.000Z", deadline: "2026-12-26", now: true, size: "ᴍ" }));
    expect(t).toMatchObject({ id: "t1", name: "책 읽기", folderId: "f1", deadline: "2026-12-26", now: true, size: "m" });
    // 시각이 붙은 완료일은 서울 날짜로 바꿔요 (UTC 16:30 = 서울 다음 날 01:30)
    expect(t.completedAt).toBe("2026-12-25");
  });

  it("매일 회고의 습관 체크를 읽어요", () => {
    const r = toDayReview(dayReviewPage("r1", "2026-12-25", { water: true, workout: true }));
    expect(r.habits).toEqual({ water: true, read: false, longform: false, english: false, workout: true });
  });
});

describe("computeProgress", () => {
  const today = "2026-12-25";
  const folders = [F("p", { start: "2026-12-01", end: "2026-12-31" }), F("c", { parentId: "p" }), F("empty")];
  const tasks = [
    T("a", { folderId: "p", completedAt: "2026-12-10" }),
    T("b", { folderId: "c", deadline: "2026-12-20" }),
    T("d", { folderId: "c", now: true, deadline: "2026-12-30" }),
    T("e", { folderId: "c", completedAt: "2026-12-11" }),
  ];
  const prog = Object.fromEntries(computeProgress(folders, tasks, today).map((p) => [p.folderId, p]));

  it("하위 폴더 할 일까지 합쳐서 세요", () => {
    expect(prog.p).toMatchObject({ done: 2, total: 4, pct: 0.5 });
    expect(prog.c).toMatchObject({ done: 1, total: 3 });
  });

  it("기간이 지난 만큼보다 덜 했으면 behind, 마감 지난 일이 있으면 late", () => {
    expect(prog.p.planned).toBeCloseTo(24 / 30);
    expect(prog.p.behind).toBe(true);
    expect(prog.p.late).toBe(true);
  });

  it("다음 할 일은 NOW가 먼저, 그다음 마감 빠른 순", () => {
    expect(prog.p.nextUp).toBe("d");
  });

  it("할 일이 없으면 진행률은 비워요", () => {
    expect(prog.empty).toMatchObject({ total: 0, pct: null, behind: false, nextUp: null });
  });

  it("폴더가 서로를 부모로 가리켜도 멈추지 않아요", () => {
    const loop = computeProgress([F("x", { parentId: "y" }), F("y", { parentId: "x" })], [T("t", { folderId: "y" })], today);
    expect(loop.find((p) => p.folderId === "x")!.total).toBe(1);
  });
});
