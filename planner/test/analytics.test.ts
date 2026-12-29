import { describe, expect, it } from "vitest";
import {
  energyDays,
  hiddenBig,
  habitStreakOne,
  appendHistory,
  areaMonth,
  burnUp,
  computeProgress,
  deadlineKeepWeekly,
  habitStreak,
  habitWeeklyRate,
  isPostponed,
  monthSummary,
  nowList,
  progressDeltaToday,
  sizeWeekly,
  statPoint,
  stateOf,
  weekBars,
} from "../shared/analytics";
import { applyTaskPatch } from "../shared/patch";
import type { DayReview, Folder, Task } from "../shared/types";

const F = (id: string, o: Partial<Folder> = {}): Folder => ({ id, name: id, goal: "", areaId: null, parentId: null, start: null, end: null, habits: false, ...o });
const T = (id: string, o: Partial<Task> = {}): Task => ({
  id,
  name: id,
  createdAt: "2026-12-01",
  state: null,
  now: false,
  deadline: null,
  firstDeadline: null,
  completedAt: null,
  size: null,
  folderId: null,
  areaId: null,
  parentId: null,
  ...o,
});
const D = (date: string, n: number): DayReview => {
  const keys = ["water", "read", "longform", "english", "workout"] as const;
  return { id: date, date, keep: "", problem: "", try: "", habits: Object.fromEntries(keys.map((k, i) => [k, i < n])) as any, energy: null };
};
const today = "2026-12-25"; // 금요일

describe("상태", () => {
  it("완료일이 있으면 상태와 상관없이 완료, 비어 있으면 할 일", () => {
    expect(stateOf(T("a", { completedAt: "2026-12-01", state: "진행 중" }))).toBe("완료");
    expect(stateOf(T("a"))).toBe("할 일");
    expect(stateOf(T("a", { state: "막힘" }))).toBe("막힘");
  });
  it("처음 마감보다 밀리면 연기", () => {
    expect(isPostponed(T("a", { firstDeadline: "2026-12-10", deadline: "2026-12-20" }))).toBe(true);
    expect(isPostponed(T("a", { deadline: "2026-12-20" }))).toBe(false);
  });
});

describe("고치기 (화면 먼저 반영)", () => {
  it("완료로 바꾸면 완료일을 오늘로, 지금 할 것은 빼요", () => {
    const t = applyTaskPatch(T("a", { now: true }), { state: "완료" }, today);
    expect(t).toMatchObject({ state: "완료", completedAt: today, now: false });
  });
  it("완료를 풀면 완료일을 지워요", () => {
    expect(applyTaskPatch(T("a", { completedAt: "2026-12-20", state: "완료" }), { done: false }, today)).toMatchObject({ state: "할 일", completedAt: null });
  });
  it("마감을 처음 바꿀 때 원래 마감을 처음 마감으로 기억해요", () => {
    const t = applyTaskPatch(T("a", { deadline: "2026-12-20" }), { deadline: "2026-12-28" }, today);
    expect(t).toMatchObject({ firstDeadline: "2026-12-20", deadline: "2026-12-28" });
    expect(isPostponed(t)).toBe(true);
  });
});

describe("홈", () => {
  it("습관 연속: 5개 중 3개 이상인 날, 오늘 아직이면 어제부터", () => {
    const days = [D("2026-12-21", 1), D("2026-12-22", 3), D("2026-12-23", 4), D("2026-12-24", 5), D(today, 0)];
    expect(habitStreak(days, today)).toBe(3);
    expect(habitStreak([...days.slice(0, 4), D(today, 3)], today)).toBe(4);
  });

  it("지금 할 것: NOW 먼저, 모자라면 3일 안 마감을 추천으로", () => {
    const tasks = [T("n1", { now: true, deadline: "2026-12-30" }), T("soon", { deadline: "2026-12-26" }), T("far", { deadline: "2027-01-30" }), T("inbox", { now: true, state: "보관함" })];
    const list = nowList(tasks, today);
    expect(list.map((x) => [x.task.id, x.suggested])).toEqual([
      ["n1", false],
      ["soon", true],
    ]);
  });

  it("이번 주 월~일 막대", () => {
    const bars = weekBars([T("a", { completedAt: "2026-12-22" }), T("b", { completedAt: "2026-12-22" }), T("c", { completedAt: "2026-12-25" })], today);
    expect(bars.map((b) => b.count)).toEqual([0, 2, 0, 0, 1, 0, 0]);
  });

  it("오늘 진행률 오른 폭", () => {
    const folders = [F("p")];
    const tasks = [T("a", { folderId: "p", completedAt: today }), T("b", { folderId: "p" }), T("c", { folderId: "p" }), T("d", { folderId: "p" })];
    expect(progressDeltaToday(folders, tasks, today)).toBe(25);
  });
});

describe("프로젝트", () => {
  const folders = [F("p", { start: "2026-12-01", end: "2026-12-31" }), F("c", { parentId: "p" }), F("empty")];
  const tasks = [
    T("a", { folderId: "p", completedAt: "2026-12-10" }),
    T("b", { folderId: "c", deadline: "2026-12-20" }),
    T("d", { folderId: "c", now: true, deadline: "2026-12-30" }),
    T("e", { folderId: "c", completedAt: "2026-12-11" }),
    T("x", { folderId: "c", state: "취소" }),
  ];
  const prog = Object.fromEntries(computeProgress(folders, tasks, today).map((p) => [p.folderId, p]));

  it("하위 폴더 할 일까지 합치고, 취소한 일은 빼요", () => {
    expect(prog.p).toMatchObject({ done: 2, total: 4, pct: 0.5 });
  });
  it("기간 지난 만큼보다 덜 했으면 behind, 마감 지난 일이 있으면 late, 다음 할 일은 NOW 먼저", () => {
    expect(prog.p.planned).toBeCloseTo(24 / 30);
    expect(prog.p).toMatchObject({ behind: true, late: true, nextUp: "d" });
  });
  it("할 일이 없으면 진행률은 비워요", () => {
    expect(prog.empty).toMatchObject({ total: 0, pct: null, behind: false });
  });
  it("계획 대비 그래프는 오늘까지 끝낸 누적을 그려요", () => {
    const b = burnUp(folders[0], tasks.filter((t) => t.folderId), today);
    expect(b[b.length - 1]).toMatchObject({ day: today, done: 2 });
    expect(b[b.length - 1].plan).toBeCloseTo((24 / 30) * 4);
  });
});

describe("성과", () => {
  it("이번 달 배정·완료·연기", () => {
    const tasks = [
      T("a", { deadline: "2026-12-10", completedAt: "2026-12-09" }),
      T("b", { firstDeadline: "2026-12-12", deadline: "2027-01-05" }),
      T("c", { completedAt: "2026-12-20" }),
      T("d", { deadline: "2026-11-30" }),
      T("e", { deadline: "2026-12-15", completedAt: "2026-12-18" }),
    ];
    expect(monthSummary(tasks, "2026-12")).toEqual({ assigned: 4, done: 3, postponed: 1, late: 1 });
  });

  it("주별 크기, 마감 지킨 비율", () => {
    const tasks = [
      T("a", { completedAt: "2026-12-22", size: "xs" }),
      T("b", { completedAt: "2026-12-23", size: "xl" }),
      T("c", { completedAt: "2026-12-23" }),
      T("d", { deadline: "2026-12-22", completedAt: "2026-12-21" }),
      T("e", { deadline: "2026-12-23" }),
    ];
    const w = sizeWeekly(tasks, today);
    expect(w[w.length - 1].counts).toMatchObject({ xs: 1, xl: 1, none: 2 });
    const k = deadlineKeepWeekly(tasks, today);
    expect(k[k.length - 1]).toMatchObject({ pct: 50, due: 2 });
  });

  it("분야별: 할 일에 분야가 없으면 폴더의 분야로 세요", () => {
    const rows = areaMonth([{ id: "A", name: "학교" }], [F("f", { areaId: "A" })], [T("a", { folderId: "f", completedAt: "2026-12-02" })], "2026-12");
    expect(rows[0]).toMatchObject({ done: 1 });
  });

  it("상태별 개수 기록은 하루에 한 점만", () => {
    const p = statPoint([T("a", { state: "보관함" }), T("b", { deadline: "2026-12-01" }), T("c", { completedAt: "2026-12-02" })], today);
    expect(p).toMatchObject({ inbox: 1, todo: 0, overdue: 1, done: 1 });
    const h = appendHistory(appendHistory([], p), { ...p, inbox: 5 });
    expect(h).toHaveLength(1);
    expect(h[0].inbox).toBe(5);
  });

  it("습관 주별 달성률은 이번 주는 오늘까지만 나눠요", () => {
    const r = habitWeeklyRate([D("2026-12-21", 5), D("2026-12-22", 0)], today, 1);
    expect(r[0].pct).toBe(20); // 월~금 5일 × 5개 = 25칸 중 5칸
  });
});

describe("저전력 모드", () => {
  const L = (date: string, h: Partial<Record<string, boolean>>, energy: DayReview["energy"] = "저전력"): DayReview => ({
    id: date,
    date,
    keep: "",
    problem: "",
    try: "",
    habits: { water: false, read: false, longform: false, english: false, workout: false, ...h } as any,
    energy,
  });
  it("저전력 날은 물·영어만 하면 연속 기록이 이어져요", () => {
    const days = [D("2026-12-22", 3), L("2026-12-23", { water: true, english: true }), D("2026-12-24", 4)];
    expect(habitStreak(days, "2026-12-24")).toBe(3);
    expect(habitStreak([...days.slice(0, 1), L("2026-12-23", { water: true }), days[2]], "2026-12-24")).toBe(1);
  });
  it("쉼인 습관은 세지도 끊지도 않아요", () => {
    const days = [D("2026-12-22", 5), L("2026-12-23", { water: true, english: true }), D("2026-12-24", 5)];
    expect(habitStreakOne(days, "workout", "2026-12-24")).toBe(2);
    expect(habitStreakOne(days, "water", "2026-12-24")).toBe(3);
  });
  it("지금 할 것: 저전력이면 작은 일만, 풀이면 같은 마감에서 큰 일 먼저", () => {
    const tasks = [T("big", { now: true, size: "xl", deadline: "2026-12-26" }), T("small", { now: true, size: "xs", deadline: "2026-12-26" }), T("mid", { now: true, size: "m", deadline: "2026-12-27" })];
    expect(nowList(tasks, today, 3, "저전력").map((x) => x.task.id)).toEqual(["small"]);
    expect(nowList(tasks, today, 3, "풀").map((x) => x.task.id)).toEqual(["big", "small", "mid"]);
    expect(hiddenBig(tasks)).toBe(2);
  });
  it("기간 날마다 에너지와 끝낸 일", () => {
    const rows = energyDays([L("2026-12-23", {})], [T("a", { completedAt: "2026-12-23" })], "2026-12-22", "2026-12-23");
    expect(rows).toEqual([
      { day: "2026-12-22", energy: null, done: 0 },
      { day: "2026-12-23", energy: "저전력", done: 1 },
    ]);
  });
});

describe("끝난 프로젝트 접기", () => {
  it("마감이 지났고 다 끝낸 폴더와 그 하위 폴더만 골라요", async () => {
    const { finishedFolderIds } = await import("../shared/analytics");
    const fo = (id: string, end: string | null, parentId: string | null = null) => ({ id, name: id, goal: "", areaId: null, parentId, start: null, end, habits: false });
    const tk = (id: string, folderId: string, done: boolean) => ({ id, name: id, createdAt: "2026-12-01", state: done ? ("완료" as const) : ("할 일" as const), now: false, deadline: null, firstDeadline: null, completedAt: done ? "2026-12-10" : null, size: null, folderId, areaId: null, parentId: null });
    const folders = [fo("a", "2026-12-20"), fo("a1", null, "a"), fo("b", "2026-12-20"), fo("c", "2027-01-10"), fo("d", null)];
    const tasks = [tk("1", "a", true), tk("2", "a1", true), tk("3", "b", true), tk("4", "b", false), tk("5", "c", true), tk("6", "d", true)];
    expect([...finishedFolderIds(folders, tasks, "2026-12-29")].sort()).toEqual(["a", "a1"]);
  });
});
