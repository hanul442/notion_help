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

import { MODE_FRAMES, resolvePreset } from "thinking-orbs";
import { DOT_FOR_MOOD } from "../web/src/orb";
import { DOT_STATES } from "../web/src/dotorb";

describe("점 구슬 (thinking-orbs)", () => {
  it("아홉 가지가 모두 점을 그리고, 상황마다 고른 점 구슬도 그 안에 있어요", () => {
    expect(DOT_STATES).toHaveLength(9);
    for (const d of DOT_STATES) {
      const { mode, opts } = resolvePreset(d.id, 64);
      expect(MODE_FRAMES[mode](64, 1.2, opts).dots.length).toBeGreaterThan(5);
    }
    for (const s of Object.values(DOT_FOR_MOOD)) expect(DOT_STATES.map((d) => d.id)).toContain(s);
  });
});
