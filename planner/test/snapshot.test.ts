import { describe, expect, it } from "vitest";
import { toDayReview, toTask } from "../src/snapshot";
import { dayReviewPage, taskPage } from "./fixtures";

describe("노션 페이지 → 화면 데이터", () => {
  it("할 일을 평범한 값으로 바꿔요", () => {
    const t = toTask(taskPage("t1", { name: "책 읽기", folder: "f1", done: "2026-12-24T16:30:00.000Z", deadline: "2026-12-26", first: "2026-12-20", now: true, size: "ᴍ", state: "진행 중", created: "2026-12-01T20:00:00.000Z" }));
    expect(t).toMatchObject({ id: "t1", name: "책 읽기", folderId: "f1", deadline: "2026-12-26", firstDeadline: "2026-12-20", now: true, size: "m", state: "진행 중" });
    // 시각이 붙은 날짜는 서울 날짜로 바꿔요 (UTC 16:30 = 서울 다음 날 01:30)
    expect(t.completedAt).toBe("2026-12-25");
    expect(t.createdAt).toBe("2026-12-02");
  });

  it("모르는 상태 값은 비워 둬요", () => {
    expect(toTask(taskPage("t1", { name: "x", state: "이상한 값" })).state).toBeNull();
  });

  it("매일 회고의 습관 체크를 읽어요", () => {
    const r = toDayReview(dayReviewPage("r1", "2026-12-25", { water: true, workout: true }));
    expect(r.habits).toEqual({ water: true, read: false, longform: false, english: false, workout: true });
  });
});
