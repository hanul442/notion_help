import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPlan, completedFolders, monthPeriod, quarterPeriod, toLocalDate } from "../src/lib.ts";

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
