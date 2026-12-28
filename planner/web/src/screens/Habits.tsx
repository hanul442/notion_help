import { habitStreak, isRest, habitStreakOne, habitWeekGrid, habitWeekdayRate, habitWeeklyRate, habitYear } from "../../../shared/analytics";
import { HABIT_KEYS, HABIT_LABEL, MIN_HABITS } from "../../../shared/types";
import { Bars, Heatmap, Lines } from "../charts";
import { CountUp, fmtDay, Fold, wd } from "../ui";
import type { ScreenProps } from "../App";

const WD = ["월", "화", "수", "목", "금", "토", "일"];

export function Habits({ snap, store }: ScreenProps) {
  const grid = habitWeekGrid(snap.days, snap.today);
  const weekly = habitWeeklyRate(snap.days, snap.today);
  const weekday = habitWeekdayRate(snap.days, snap.today);
  const best = weekday.indexOf(Math.max(...weekday));
  const byDay = new Map(snap.days.map((d) => [d.date, d]));
  const today = byDay.get(snap.today);
  const on = (k: (typeof HABIT_KEYS)[number]) => !!today?.habits[k];
  const low = today?.energy === "저전력";
  const doneN = HABIT_KEYS.filter(on).length;
  const streak = habitStreak(snap.days, snap.today);
  return (
    <>
      {/* 오늘 체크: 큰 동그라미 다섯 개 + 연속 일수 큰 숫자 */}
      <div className="panel habit-hero">
        <div className="habit-top">
          <div>
            <div className="hero-k">오늘</div>
            <div className="hero-num digit">
              {doneN}
              <small>/ 5</small>
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div className="hero-k">연속</div>
            <div className="hero-num digit">
              <CountUp value={streak} />
              <small>일</small>
            </div>
          </div>
        </div>
        <div className="habit-rings">
          {HABIT_KEYS.map((k) => {
            const rest = low && !MIN_HABITS.includes(k) && !on(k);
            const n = habitStreakOne(snap.days, k, snap.today);
            return (
              <button
                key={k}
                className={`habit-ring${on(k) ? " on" : ""}${rest ? " rest" : ""}`}
                aria-pressed={on(k)}
                aria-label={`${HABIT_LABEL[k]} ${on(k) ? "했어요" : "아직"}, 연속 ${n}일`}
                onClick={() => store.toggleHabit(k, !on(k))}
              >
                <span className="ring-dot">{on(k) ? "✓" : rest ? "쉼" : ""}</span>
                <span className="ring-name">{HABIT_LABEL[k]}</span>
                <span className="ring-n">{n}일</span>
              </button>
            );
          })}
        </div>
        {low && <div className="hero-legend">저전력 날이라 물·영어만 하면 연속 기록이 이어져요.</div>}
        {!today && <div className="hero-legend">오늘 회고 페이지가 아직 없어서, 처음 누를 때 만들어요.</div>}
      </div>

      <div className="grid two" style={{ marginTop: 12 }}>
        <div className="card">
          <h2>
            주별 달성률 <small>최근 12주 · 이번 주 {Math.round(weekly[weekly.length - 1]?.pct ?? 0)}%</small>
          </h2>
          <Lines
            labels={weekly.map((w) => fmtDay(w.week))}
            series={[
              {
                label: "달성률",
                color: "var(--green)",
                values: weekly.map((w) => Math.round(w.pct)),
              },
            ]}
            max={100}
            unit="%"
          />
        </div>
        <div className="card">
          <h2>
            1년 달력 <small>진할수록 많이 지킨 날</small>
          </h2>
          <Heatmap cells={habitYear(snap.days, snap.today)} levels={5} label="습관 달력" />
        </div>
        <Fold title="습관별 지난 7일" sub="칸마다 한 날">
          {HABIT_KEYS.map((k) => (
            <div className="row" key={k}>
              <div style={{ width: 44 }}>{HABIT_LABEL[k]}</div>
              <div
                className="grow"
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(7, 1fr)",
                  gap: 4,
                }}
              >
                {grid.map((g) => (
                  <i
                    key={g.day}
                    className={`cell${g.habits[k] ? " on" : isRest(byDay.get(g.day), k) ? " rest" : ""}`}
                    title={`${fmtDay(g.day)} ${wd(g.day)}${isRest(byDay.get(g.day), k) ? " · 쉼" : ""}`}
                  />
                ))}
              </div>
            </div>
          ))}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "44px repeat(7, 1fr)",
              gap: 4,
              fontSize: 12,
              color: "var(--muted)",
              marginTop: 4,
            }}
          >
            <span />
            {grid.map((g) => (
              <span key={g.day} style={{ textAlign: "center" }}>
                {wd(g.day)}
              </span>
            ))}
          </div>
        </Fold>
        <Fold title="요일별" sub={`제일 잘 되는 날 ${WD[best]}요일`}>
          <Bars
            labels={WD}
            stacks={[
              {
                label: "달성률",
                color: "var(--green)",
                values: weekday.map((v) => Math.round(v)),
              },
            ]}
            highlight={best}
            max={100}
            unit="%"
          />
        </Fold>
      </div>
    </>
  );
}
