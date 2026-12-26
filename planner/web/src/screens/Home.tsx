import { habitStreak, monthSummary, nowList, progressDeltaToday, weekBars } from "../../../shared/analytics";
import { monthKey } from "../../../shared/dates";
import { Bars } from "../charts";
import { HabitToggles, Icon, TaskRow, wd } from "../ui";
import type { ScreenProps } from "../App";
import { seasonOf, seasonScores } from "../../../shared/tier";
import { seasonText, TierRows } from "../tier";

export function Home({ snap, store, openTask, openCapture, go }: ScreenProps) {
  const { tasks, today } = snap;
  const doneToday = tasks.filter((t) => t.completedAt === today).length;
  const streak = habitStreak(snap.days, today);
  const delta = progressDeltaToday(snap.folders, tasks, today);
  const now = nowList(tasks, today);
  const week = weekBars(tasks, today);
  const month = monthSummary(tasks, monthKey(today));
  const season = seasonOf(today);
  const scores = seasonScores(snap, season);
  const total = scores.reduce((s, x) => s + x.score, 0);

  return (
    <>
      <div className="stats">
        <div className="card stat">
          <div className="label">오늘 끝낸 일</div>
          <div className="num">{doneToday}</div>
        </div>
        <div className="card stat">
          <div className="label">습관 연속</div>
          <div className="num">
            {streak}
            <small>일</small>
          </div>
        </div>
        <div className="card stat">
          <div className="label">진행률 오늘</div>
          <div className={`num${delta > 0 ? " up" : ""}`}>
            +{Math.round(delta * 10) / 10}
            <small>%p</small>
          </div>
        </div>
      </div>

      <div className="grid two" style={{ marginTop: 12 }}>
        <div>
          <div className="card">
            <h2>
              지금 할 것 <small>3개까지</small>
            </h2>
            {now.length === 0 && <div className="empty">지금 할 것이 비어 있어요. 할 일을 눌러 "지금 할 것에 넣기"를 고르면 여기 떠요.</div>}
            {now.map(({ task, suggested }) => (
              <TaskRow
                key={task.id}
                t={task}
                store={store}
                today={today}
                folders={snap.folders}
                onOpen={openTask}
                extra={
                  suggested ? (
                    <button className="btn small" onClick={() => store.patchTask(task.id, { now: true })}>
                      추천 · 넣기
                    </button>
                  ) : null
                }
              />
            ))}
          </div>
          <button className="capture" style={{ marginTop: 12 }} onClick={openCapture}>
            <Icon name="clip" /> 떠오른 것 붙여넣기 · 수집
            {store.outbox > 0 && <span className="tag amber" style={{ marginLeft: 8 }}>보낼 것 {store.outbox}줄</span>}
          </button>
          <div className="card" style={{ marginTop: 12 }}>
            <h2>
              오늘 습관 <small>5개 중 3개 이상이면 연속에 들어가요</small>
            </h2>
            <HabitToggles snap={snap} store={store} />
          </div>
        </div>
        <div className="card">
          <h2>
            이번 주 끝낸 일 <small>이번 달 배정 {month.assigned} · 완료 {month.done} · 연기 {month.postponed}</small>
          </h2>
          <Bars
            labels={week.map((w) => wd(w.day))}
            stacks={[{ label: "끝낸 일", color: "var(--green)", values: week.map((w) => w.count) }]}
            highlight={week.findIndex((w) => w.day === today)}
            height={150}
          />
          <div className="muted" style={{ fontSize: 13, marginTop: 6 }}>
            이번 주 {week.reduce((s, w) => s + w.count, 0)}개 끝냈어요.
          </div>
          <h2 style={{ marginTop: 18 }}>
            <span>
              시즌 티어 <small>합계 {total.toLocaleString("ko-KR")}점</small>
            </span>
            <button className="btn small ghost" onClick={() => go("stats")}>
              자세히
            </button>
          </h2>
          <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>
            {seasonText(season, today)}
          </div>
          {scores.length ? <TierRows scores={scores.slice(0, 5)} /> : <div className="empty">분야가 없어요.</div>}
        </div>
      </div>
    </>
  );
}
