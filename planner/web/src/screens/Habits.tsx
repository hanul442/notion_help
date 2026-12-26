import { isRest, habitStreakOne, habitWeekGrid, habitWeekdayRate, habitWeeklyRate, habitYear } from "../../../shared/analytics";
import { HABIT_KEYS, HABIT_LABEL } from "../../../shared/types";
import { Bars, Heatmap, Lines } from "../charts";
import { fmtDay, HabitToggles, wd } from "../ui";
import type { ScreenProps } from "../App";

export function Habits({ snap, store }: ScreenProps) {
  const grid = habitWeekGrid(snap.days, snap.today);
  const weekly = habitWeeklyRate(snap.days, snap.today);
  const weekday = habitWeekdayRate(snap.days, snap.today);
  const best = weekday.indexOf(Math.max(...weekday));
  const byDay = new Map(snap.days.map((d) => [d.date, d]));
  return (
    <>
      <div className="card">
        <h2>오늘 체크</h2>
        <HabitToggles snap={snap} store={store} />
      </div>
      <div className="grid two" style={{ marginTop: 12 }}>
        <div className="card">
          <h2>
            습관별 연속 <small>지난 7일</small>
          </h2>
          {HABIT_KEYS.map((k) => (
            <div className="row" key={k}>
              <div style={{ width: 44 }}>{HABIT_LABEL[k]}</div>
              <div className="grow" style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4 }}>
                {grid.map((g) => (
                  <i
                    key={g.day}
                    className={`cell${g.habits[k] ? " on" : isRest(byDay.get(g.day), k) ? " rest" : ""}`}
                    title={`${fmtDay(g.day)} ${wd(g.day)}${isRest(byDay.get(g.day), k) ? " · 쉼" : ""}`}
                  />
                ))}
              </div>
              <div style={{ width: 52, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                <b>{habitStreakOne(snap.days, k, snap.today)}</b>
                <span className="muted">일</span>
              </div>
            </div>
          ))}
          <div style={{ display: "grid", gridTemplateColumns: "44px repeat(7, 1fr) 52px", gap: 4, fontSize: 10, color: "var(--faint)", marginTop: 4 }}>
            <span />
            {grid.map((g) => (
              <span key={g.day} style={{ textAlign: "center" }}>
                {wd(g.day)}
              </span>
            ))}
            <span />
          </div>
        </div>
        <div className="card">
          <h2>
            주별 달성률 <small>최근 12주</small>
          </h2>
          <Lines labels={weekly.map((w) => fmtDay(w.week))} series={[{ label: "달성률", color: "var(--green)", values: weekly.map((w) => Math.round(w.pct)) }]} max={100} unit="%" />
          <div className="muted" style={{ fontSize: 13 }}>이번 주 {Math.round(weekly[weekly.length - 1]?.pct ?? 0)}%</div>
        </div>
        <div className="card">
          <h2>
            1년 달력 <small>진할수록 많이 지킨 날</small>
          </h2>
          <Heatmap cells={habitYear(snap.days, snap.today)} levels={5} label="습관 달력" />
        </div>
        <div className="card">
          <h2>
            요일별 <small>최근 12주 · 제일 잘 되는 날 {["월", "화", "수", "목", "금", "토", "일"][best]}요일</small>
          </h2>
          <Bars labels={["월", "화", "수", "목", "금", "토", "일"]} stacks={[{ label: "달성률", color: "var(--green)", values: weekday.map((v) => Math.round(v)) }]} highlight={best} max={100} unit="%" />
        </div>
      </div>
    </>
  );
}
