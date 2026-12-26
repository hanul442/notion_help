// 화면 여섯 개가 예시 데이터로 오류 없이 그려지는지 확인해요.
import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { makeDemo } from "../web/src/demo";
import { Home } from "../web/src/screens/Home";
import { Projects } from "../web/src/screens/Projects";
import { Habits } from "../web/src/screens/Habits";
import { Manage } from "../web/src/screens/Manage";
import { Stats } from "../web/src/screens/Stats";
import { Review } from "../web/src/screens/Review";
import type { ScreenProps } from "../web/src/App";

const snap = makeDemo();
const noop = async () => undefined as any;
const store = { snap, loading: false, error: null, setError: () => {}, reload: noop, patchTask: noop, addTask: noop, toggleHabit: noop, saveReview: noop, classify: noop, commit: noop, memoDone: noop, savePeriod: noop, outbox: 2, flush: noop } as any;
const props: ScreenProps = { snap, store, openTask: () => {}, openCapture: () => {}, go: () => {} };

describe("화면 그리기", () => {
  for (const [name, C, must] of [
    ["홈", Home, "프로젝트 진행률"],
    ["프로젝트", Projects, "포트폴리오"],
    ["습관", Habits, "1년 달력"],
    ["관리", Manage, "보관함"],
    ["성과", Stats, "지난 시즌"],
    ["회고·메모", Review, "기간 회고"],
  ] as const) {
    it(`${name} 화면`, () => {
      const html = renderToString(<C {...props} />);
      expect(html).toContain(must);
      expect(html).not.toContain("NaN");
    });
  }
});
