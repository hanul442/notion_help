import { describe, expect, it } from "vitest";
import { dueLabel, folderProgress, isBehind, plainName, sortForEnergy, streak, weekRate, weekStart, dayKey } from "./logic";
import type { Folder, Task } from "./types";

const T = (p: Partial<Task>): Task => ({
  id: Math.random().toString(36).slice(2), folder_id: null, parent_id: null, title: "t", due: null, done_at: null,
  size: null, urgency: null, state: "todo", blocked_note: null, checklist: [], notes: null, result_url: null,
  created_at: "2026-12-01T00:00:00Z", ...p,
});
const F = (p: Partial<Folder>): Folder => ({ id: "f", area_id: null, parent_id: null, name: "F", goal: null, start_date: null, end_date: null, status: "active", sort: 0, ...p });
const today = new Date(2026, 11, 23);

describe("folderProgress", () => {
  it("counts tasks in sub-folders and compares with time passed", () => {
    const parent = F({ id: "p", start_date: "2026-12-13", end_date: "2027-01-02" });
    const child = F({ id: "c", parent_id: "p" });
    const tasks = [T({ folder_id: "p", state: "done" }), T({ folder_id: "c" }), T({ folder_id: "c" }), T({ folder_id: "c" })];
    const p = folderProgress(parent, [parent, child], tasks, today);
    expect(p.total).toBe(4);
    expect(p.pct).toBe(25);
    expect(p.expected).toBe(50);
    expect(isBehind(p)).toBe(true);
  });
  it("has no percentage without tasks", () => {
    expect(folderProgress(F({}), [], [], today).pct).toBeNull();
  });
});

describe("sortForEnergy", () => {
  const tasks = [T({ id: "a", size: "xs", due: "2026-12-30" }), T({ id: "b", size: "xl", due: "2027-01-10" }), T({ id: "c", size: "m", due: "2026-12-24" })];
  it("puts big work first on a full day", () => expect(sortForEnergy(tasks, "high")[0].id).toBe("b"));
  it("puts small work first on an easy day", () => expect(sortForEnergy(tasks, "low")[0].id).toBe("a"));
  it("goes by deadline on a normal day", () => expect(sortForEnergy(tasks, "mid")[0].id).toBe("c"));
});

describe("streak", () => {
  it("counts back from yesterday when today is still empty", () => {
    const tasks = [T({ state: "done", done_at: new Date(2026, 11, 22, 10).toISOString() })];
    const logs = [{ habit_id: "h", day: "2026-12-21" }];
    expect(streak(tasks, logs, today)).toBe(2);
  });
});

describe("weekRate", () => {
  it("uses Monday to Sunday", () => {
    expect(dayKey(weekStart(today))).toBe("2026-12-21");
    const tasks = [T({ due: "2026-12-22", state: "done", done_at: new Date(2026, 11, 22).toISOString() }), T({ due: "2026-12-27" }), T({ due: "2026-12-28" })];
    expect(weekRate(tasks, today)).toEqual({ done: 1, total: 2, pct: 50 });
  });
});

describe("labels", () => {
  it("reads due dates in words", () => {
    expect(dueLabel("2026-12-23", today)).toBe("오늘");
    expect(dueLabel("2026-12-21", today)).toBe("2일 지남");
    expect(dueLabel("2027-01-15", today)).toBe("1/15");
  });
  it("turns small caps into plain letters", () => expect(plainName("ᴛʀɪᴀᴅ ᴡᴀʀɢᴀᴍᴇ")).toBe("TRIAD WARGAME"));
});
