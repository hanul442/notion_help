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
    ["홈", Home, "지금 할 것"],
    ["프로젝트", Projects, "전체 진행률"],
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

describe("D1 로 바꾸며 더한 화면", () => {
  it("가져오기·백업 카드", async () => {
    const { DataCard } = await import("../web/src/data");
    const html = renderToString(<DataCard snap={snap} store={store} />);
    expect(html).toContain("백업 파일 받기");
    expect(html).toContain("/api/export");
  });
  it("폴더 만들기·고치기", async () => {
    const { FolderSheet } = await import("../web/src/ui");
    const f = snap.folders.find((x) => !x.habits)!;
    expect(renderToString(<FolderSheet folder={null} snap={snap} store={store} onClose={() => {}} />)).toContain("새 폴더");
    const html = renderToString(<FolderSheet folder={f} snap={snap} store={store} onClose={() => {}} />);
    expect(html).toContain("폴더 고치기");
    expect(html).toContain(f.name);
  });
  it("지우기 버튼과 을/를", async () => {
    const { FolderSheet, TaskSheet, eulReul } = await import("../web/src/ui");
    const f = snap.folders.find((x) => !x.habits)!;
    expect(renderToString(<FolderSheet folder={f} snap={snap} store={store} onClose={() => {}} />)).toContain("폴더 지우기");
    expect(renderToString(<FolderSheet folder={snap.folders.find((x) => x.habits)!} snap={snap} store={store} onClose={() => {}} />)).toContain("습관 폴더는 지울 수 없어요");
    expect(renderToString(<TaskSheet t={snap.tasks[0]} snap={snap} store={store} onClose={() => {}} />)).toContain("지우기");
    expect([eulReul("계량 1주"), eulReul("포트폴리오 폴더"), eulReul("할 일"), eulReul("PR")]).toEqual(["를", "를", "을", "을(를)"]);
  });
  it("회고에 마감 지난 할 일 정리 카드", () => {
    const late = snap.tasks.filter((t) => !t.completedAt && t.state !== "취소" && t.deadline && t.deadline < snap.today).length;
    const html = renderToString(<Review {...props} />).replace(/<!-- -->/g, "");
    if (late) expect(html).toContain(`마감 지난 할 일 ${late}개`);
    else expect(html).not.toContain("마감 지난 할 일");
  });
  it("노션 링크가 남지 않음", () => {
    for (const C of [Home, Projects, Manage, Review]) expect(renderToString(<C {...props} />)).not.toContain("notion.so");
  });
});
