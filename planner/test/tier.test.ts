import { describe, expect, it } from "vitest";
import { areaScore, pointsFor, seasonDaysLeft, seasonOf, seasonRange, prevSeason, tierOf } from "../shared/tier";
import type { Folder, Task, Upload } from "../shared/types";

const F = (id: string, p: Partial<Folder> = {}): Folder => ({ id, name: id, goal: "", areaId: null, parentId: null, start: null, end: null, habits: false, ...p });
const T = (id: string, p: Partial<Task> = {}): Task => ({ id, name: id, createdAt: "2026-10-01", state: null, now: false, deadline: null, firstDeadline: null, completedAt: null, size: null, folderId: null, areaId: null, parentId: null, ...p });
const area = { id: "a", name: "ᴡᴏʀᴋ" };

describe("시즌", () => {
  it("분기로 나눠요", () => {
    expect(seasonOf("2026-12-26")).toBe("2026-Q4");
    expect(seasonRange("2026-Q4")).toEqual({ start: "2026-10-01", end: "2026-12-31" });
    expect(prevSeason("2027-Q1")).toBe("2026-Q4");
    expect(seasonDaysLeft("2026-12-26")).toBe(6);
  });
});

describe("티어 구간", () => {
  it("노션 ᴛɪᴇʀ 수식과 같은 구간", () => {
    expect(tierOf(0).name).toBe("ɪʀᴏɴ");
    expect(tierOf(99).name).toBe("ɪʀᴏɴ");
    expect(tierOf(100).name).toBe("ʙʀᴏɴᴢᴇ");
    expect(tierOf(450).name).toBe("ɢᴏʟᴅ");
    const g = tierOf(575);
    expect(g.toNext).toBe(125);
    expect(g.pct).toBe(50);
    expect(tierOf(1400)).toMatchObject({ name: "ᴍᴀꜱᴛᴇʀ", next: null, pct: 100 });
  });
});

describe("분야 점수 (노션 ꜱᴄᴏʀᴇ 수식)", () => {
  const folders = [F("p", { areaId: "a" }), F("c", { parentId: "p" }), F("g", { parentId: "c" }), F("h", { areaId: "a", habits: true }), F("other", { areaId: "b" })];
  it("크기별 점수, 이번 시즌만, 3단계 폴더까지", () => {
    const tasks = [
      T("1", { folderId: "p", size: "xl", completedAt: "2026-11-02" }), // 80
      T("2", { folderId: "g", size: "xs", completedAt: "2026-12-01" }), // 5 (손자 폴더)
      T("3", { areaId: "a", completedAt: "2026-10-05" }), // 크기 없음 10
      T("4", { folderId: "p", size: "m", completedAt: "2026-09-30" }), // 지난 시즌
      T("5", { folderId: "other", size: "l", completedAt: "2026-11-01" }), // 다른 분야
      T("6", { folderId: "c" }), // 안 끝남
    ];
    const s = areaScore(area, folders, tasks, [], "2026-Q4");
    expect(s.tasks).toBe(95);
    expect(s.doneTasks).toBe(3);
  });
  it("폴더와 바로 아래 폴더 할 일이 다 끝나면 +100", () => {
    const tasks = [T("1", { folderId: "c", size: "s", completedAt: "2026-11-02" }), T("2", { folderId: "g", size: "s", completedAt: "2026-11-03" })];
    const s = areaScore(area, folders, tasks, [], "2026-Q4");
    // c(자기+g)와 g 둘 다 다 끝남. p는 자기와 c만 봐서 c 할 일이 끝났으니 끝남 → 3개
    expect(s.doneFolders).toBe(3);
    expect(s.score).toBe(20 + 300);
  });
  it("습관 폴더는 7개마다 30점, 할 일 점수에는 안 들어가요", () => {
    const tasks = Array.from({ length: 15 }, (_, i) => T(`h${i}`, { folderId: "h", size: "xl", completedAt: "2026-11-10" }));
    const s = areaScore(area, folders, tasks, [], "2026-Q4");
    expect(s.habits).toBe(60);
    expect(s.tasks).toBe(0);
  });
  it("업로드 끝낸 콘텐츠 하나에 40점", () => {
    const ups: Upload[] = [
      { id: "u1", date: "2026-12-01", areaIds: ["a"] },
      { id: "u2", date: "2026-09-01", areaIds: ["a"] },
      { id: "u3", date: "2026-12-01", areaIds: ["b"] },
    ];
    expect(areaScore(area, folders, [], ups, "2026-Q4").uploads).toBe(40);
  });
  it("끝내면 붙는 점수", () => {
    expect(pointsFor(T("x", { folderId: "p", size: "l" }), folders)).toBe(40);
    expect(pointsFor(T("x", { folderId: "h" }), folders)).toBeNull();
    expect(pointsFor(T("x"), folders)).toBeNull();
  });
});
