import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPlan, completedFolders, dayLinks, dayPeriod, keyFromPeriod, monthPeriod, quarterPeriod, toLocalDate, weekChain, weekPeriod } from "../src/lib.ts";

test("기간 키와 날짜 범위", () => {
  assert.deepEqual(
    { ...monthPeriod("2026-02-10") },
    { kind: "month", key: "2026-02", start: "2026-02-01", end: "2026-02-28", label: "ᴍᴏɴᴛʜ", parentKey: "2026 Q1" },
  );
  assert.equal(quarterPeriod("2026-12-15").key, "2026 Q4");
  assert.equal(quarterPeriod("2026-12-15").end, "2026-12-31");
  assert.equal(monthPeriod("2028-02-01").end, "2028-02-29");
});

test("시각이 있는 완료일은 서울 기준 날짜로", () => {
  assert.equal(toLocalDate("2026-11-30T16:30:00.000Z"), "2026-12-01");
  assert.equal(toLocalDate("2026-12-15"), "2026-12-15");
});

test("폴더 완료 판정", () => {
  const folders = [
    { id: "root", upperId: null, habits: false },
    { id: "a", upperId: "root", habits: false },
    { id: "b", upperId: "root", habits: false },
    { id: "habit", upperId: null, habits: true },
    { id: "empty", upperId: null, habits: false },
  ];
  const tasks = [
    { id: "t1", completedAt: "2026-11-03", folderId: "a" },
    { id: "t2", completedAt: "2026-12-02", folderId: "b" },
    { id: "t3", completedAt: null, folderId: "b" },
    { id: "h1", completedAt: "2026-12-01", folderId: "habit" },
  ];
  let done = completedFolders(folders, tasks);
  assert.deepEqual([...done.keys()].sort(), ["a"]);

  tasks[2].completedAt = "2026-12-20";
  done = completedFolders(folders, tasks);
  assert.equal(done.get("b"), "2026-12-20");
  assert.equal(done.get("root"), "2026-12-20"); // 하위 폴더 중 가장 늦은 날
  assert.equal(done.has("habit"), false);
  assert.equal(done.has("empty"), false);
});

test("계획: 태스크는 달에만, 폴더는 년·분기·달 모두에", () => {
  const plan = buildPlan(
    [{ id: "f", upperId: null, habits: false }],
    [
      { id: "t1", completedAt: "2026-10-31", folderId: "f" },
      { id: "t2", completedAt: "2026-12-15", folderId: "f" },
    ],
  );
  assert.deepEqual([...plan.periods.keys()].sort(), ["2026", "2026 Q4", "2026-10", "2026-12"]);
  assert.deepEqual([...plan.tasksByMonth.get("2026-12")!], ["t2"]);
  assert.equal(plan.tasksByMonth.has("2026 Q4"), false);
  for (const k of ["2026", "2026 Q4", "2026-12"]) assert.ok(plan.foldersByPeriod.get(k)!.has("f"));
  assert.equal(plan.foldersByPeriod.has("2026-10"), false);
});

test("순환 연결된 폴더는 끝나지 않은 것으로", () => {
  const done = completedFolders(
    [
      { id: "x", upperId: "y", habits: false },
      { id: "y", upperId: "x", habits: false },
    ],
    [{ id: "t", completedAt: "2026-12-01", folderId: "x" }],
  );
  assert.equal(done.size, 0);
});

test("ISO 주: 월~일, 목요일 기준 해와 달", () => {
  const w = weekPeriod("2026-12-16");
  assert.deepEqual(
    { ...w },
    { kind: "week", key: "2026-W51", start: "2026-12-14", end: "2026-12-20", label: "ᴡᴇᴇᴋ", parentKey: "2026-12" },
  );
  assert.equal(weekPeriod("2026-12-20").key, "2026-W51"); // 일요일은 그 주
  assert.equal(weekPeriod("2026-12-21").key, "2026-W52");
  // 2026-12-28(월)~2027-01-03(일): 목요일이 12/31이라 2026-W53, 12월 아래
  assert.equal(weekPeriod("2027-01-02").key, "2026-W53");
  assert.equal(weekPeriod("2027-01-02").parentKey, "2026-12");
  assert.equal(weekPeriod("2027-01-04").key, "2027-W01");
  // 2027-03-29(월)~04-04: 목요일 4/1이라 4월 아래
  assert.equal(weekPeriod("2027-03-30").parentKey, "2027-04");
  assert.deepEqual(weekChain("2027-03-30").map((p) => p.key), ["2027", "2027 Q2", "2027-04", "2027-W13"]);
});

test("회고 페이지 키: ᴘᴇʀɪᴏᴅ+ᴅᴀᴛᴇ 우선", () => {
  assert.equal(keyFromPeriod("ᴡᴇᴇᴋ", "2026-12-14"), "2026-W51");
  assert.equal(keyFromPeriod("ᴍᴏɴᴛʜ", "2026-12-01"), "2026-12");
  assert.equal(keyFromPeriod("ǫᴜᴀʀᴛᴇʀ", "2026-10-01"), "2026 Q4");
  assert.equal(keyFromPeriod("ʏᴇᴀʀ", "2026-01-01"), "2026");
  assert.equal(keyFromPeriod("ᴅᴀʏ", "2026-12-16"), null);
  assert.equal(keyFromPeriod(null, "2026-12-16"), null);
});

test("계획: 이번 주는 늘 만들고, 완료·마감 태스크를 주와 달에", () => {
  const today = "2026-12-16";
  const plan = buildPlan(
    [],
    [
      { id: "done", completedAt: "2026-12-15", folderId: null, deadline: "2026-12-17" },
      { id: "late", completedAt: null, folderId: null, deadline: "2026-12-10" },
      { id: "future", completedAt: null, folderId: null, deadline: "2027-01-05" },
      { id: "old", completedAt: "2026-06-01", folderId: null, deadline: "2026-06-01" },
    ],
    today,
  );
  assert.ok(plan.periods.has("2026-W51"));
  assert.ok(plan.periods.has("2026-W50"));
  assert.equal(plan.periods.has("2027-W02"), false); // 미래 주는 만들지 않음
  assert.equal(plan.periods.has("2027-01"), false); // 미래 달도
  assert.equal(plan.periods.has("2026-W22"), false); // 오래된 주는 만들지 않음
  assert.ok(plan.periods.has("2026-06")); // 달은 예전처럼
  assert.deepEqual([...plan.tasksByWeek.get("2026-W51")!], ["done"]);
  assert.deepEqual([...plan.plannedBy.get("2026-W51")!], ["done"]);
  assert.deepEqual([...plan.plannedBy.get("2026-W50")!], ["late"]);
  assert.deepEqual([...plan.plannedBy.get("2026-12")!].sort(), ["done", "late"]);
  assert.equal(plan.plannedBy.has("2026-06"), false); // 오래된 달의 마감은 건드리지 않음
  assert.deepEqual([...plan.tasksByMonth.get("2026-06")!], ["old"]);
});

test("계획: 오늘을 안 주면 예전처럼 주는 없음", () => {
  const plan = buildPlan([], [{ id: "t", completedAt: "2026-12-15", folderId: null }]);
  assert.equal([...plan.periods.values()].some((p) => p.kind === "week"), false);
});

test("매일 회고는 위 회고가 비었을 때만 그 주에", () => {
  assert.deepEqual(
    dayLinks([
      { id: "a", date: "2026-12-16", hasUpper: false },
      { id: "b", date: "2026-12-16", hasUpper: true },
      { id: "c", date: null, hasUpper: false },
    ]),
    [{ id: "a", weekKey: "2026-W51" }],
  );
});

test("매일 회고 하루는 날짜 이름, 그 주 아래", () => {
  assert.deepEqual(
    { ...dayPeriod("2026-12-20") },
    { kind: "day", key: "2026-12-20", start: "2026-12-20", end: "2026-12-20", label: "ᴅᴀʏ", parentKey: "2026-W51" },
  );
  // 해를 넘는 주: 2026-12-31(목)은 2026-W53
  assert.equal(dayPeriod("2027-01-01").parentKey, "2026-W53");
});
