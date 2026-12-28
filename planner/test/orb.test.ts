import { describe, expect, it } from "vitest";
import { pickMood } from "../web/src/orb";

describe("구슬 고르기", () => {
  const base = { running: false, thinking: false, allDone: false, energy: null as string | null };
  it("집중 > AI 생각 > 다 끝냄 > 에너지 > 기본 순서로 골라요", () => {
    expect(pickMood(base)).toBe("calm");
    expect(pickMood({ ...base, energy: "보통" })).toBe("calm");
    expect(pickMood({ ...base, energy: "풀" })).toBe("full");
    expect(pickMood({ ...base, energy: "저전력" })).toBe("low");
    expect(pickMood({ ...base, energy: "저전력", allDone: true })).toBe("done");
    expect(pickMood({ ...base, allDone: true, thinking: true })).toBe("think");
    expect(pickMood({ ...base, thinking: true, running: true })).toBe("focus");
  });
});
