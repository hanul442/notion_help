import { describe, expect, it } from "vitest";
import { mergeResults, parseAiAnswer, ruleClassify, splitLines } from "../shared/classify";
import type { Folder } from "../shared/types";

const folders: Folder[] = [
  { id: "f1", name: "포트폴리오", goal: "", areaId: null, parentId: null, start: null, end: null, habits: false },
  { id: "f2", name: "통계학 복습", goal: "", areaId: null, parentId: null, start: null, end: null, habits: false },
];

describe("붙여넣기 규칙", () => {
  it("빈 줄은 빼고 50줄까지만", () => {
    expect(splitLines("a\n\n  b  \n")).toEqual(["a", "b"]);
  });
  it("- 는 할 일, * 는 메모, #폴더는 그 폴더", () => {
    expect(ruleClassify("- 빨간 칸 채우기 #포트폴리오", folders)).toEqual({ text: "빨간 칸 채우기", kind: "task", folderId: "f1" });
    expect(ruleClassify("* 그래프가 동기부여", folders)).toMatchObject({ kind: "memo", folderId: null });
    expect(ruleClassify("#통계 2주차 문제", folders)).toMatchObject({ kind: null, folderId: "f2", text: "2주차 문제" });
  });
  it("말끝으로도 알아봐요", () => {
    expect(ruleClassify("다희누나 선물 정하기", folders).kind).toBe("task");
    expect(ruleClassify("그래프 보는 게 동기부여인 듯", folders).kind).toBe("memo");
    expect(ruleClassify("홍콩 일정", folders).kind).toBeNull();
  });
});

describe("AI 답 읽기", () => {
  it("JSON 배열을 찾고, 폴더는 id나 이름으로 받아요", () => {
    const raw = '여기요: [{"i":0,"kind":"task","folder":"포트폴리오"},{"i":1,"kind":"memo","folder":null},{"i":9,"kind":"task"}]';
    expect(parseAiAnswer(raw, 2, folders)).toEqual([
      { kind: "task", folderId: "f1" },
      { kind: "memo", folderId: null },
    ]);
  });
  it("형식이 틀리면 null", () => {
    expect(parseAiAnswer("모르겠어요", 2, folders)).toBeNull();
  });
  it("규칙 > AI > 아무것도 없으면 할 일", () => {
    const items = mergeResults(
      [
        { text: "a", kind: "memo", folderId: null },
        { text: "b", kind: null, folderId: null },
        { text: "c", kind: null, folderId: null },
      ],
      [null, { kind: "memo", folderId: "f1" }, null],
    );
    expect(items.map((i) => [i.kind, i.folderId, i.source])).toEqual([
      ["memo", null, "rule"],
      ["memo", "f1", "ai"],
      ["task", null, "none"],
    ]);
  });
});
