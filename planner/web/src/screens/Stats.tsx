import { useState } from "react";
import { areaMonth, deadlineKeepWeekly, doneYear, habitWeeklyRate, monthSummary, SIZE_STACK, sizeWeekly } from "../../../shared/analytics";
import { monthKey } from "../../../shared/dates";
import { SIZE_LABEL } from "../../../shared/types";
import { Bars, Donut, Heatmap, HBars, Lines } from "../charts";
import { CountUp, fmtDay } from "../ui";
import type { ScreenProps } from "../App";
import { addDays } from "../../../shared/dates";
import { prevSeason, seasonOf, seasonRange, seasonScores } from "../../../shared/tier";
import { seasonText, TierBadge, TierCard } from "../tier";

const SIZE_COLOR: Record<string, string> = {
  none: "var(--line-2)",
  xs: "color-mix(in srgb, var(--green) 35%, transparent)",
  s: "color-mix(in srgb, var(--green) 55%, transparent)",
  m: "color-mix(in srgb, var(--green) 80%, transparent)",
  l: "var(--green)",
  xl: "var(--blue)",
};

function shiftMonth(m: string, n: number) {
  const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

export function Stats({ snap }: ScreenProps) {
  const [month, setMonth] = useState(monthKey(snap.today));
  const [group, setGroup] = useState<"month" | "flow">("month");
  const sum = monthSummary(snap.tasks, month);
  const h = snap.history;
  const sizes = sizeWeekly(snap.tasks, snap.today);
  const keep = deadlineKeepWeekly(snap.tasks, snap.today);
  const areas = areaMonth(snap.areas, snap.folders, snap.tasks, month);
  const habit = habitWeeklyRate(snap.days, snap.today, 8);
  const year = doneYear(snap.tasks, snap.today);
  const lastKeep = [...keep].reverse().find((k) => k.pct !== null);
  const season = seasonOf(snap.today);
  const scores = seasonScores(snap, season);
  const lastScores = new Map(seasonScores(snap, prevSeason(season)).map((x) => [x.area.id, x]));
  const total = scores.reduce((s, x) => s + x.score, 0);
  const sStart = seasonRange(season).start;
  const seasonHist = h.filter((p) => p.scores && p.date >= sStart);
  const weekAgo = [...seasonHist].reverse().find((p) => p.date <= addDays(snap.today, -7)) ?? null;

  return (
    <>
      {/* 티어를 맨 위 주인공으로: 큰 배지 + 시즌 합계 큰 숫자, 점수 설명은 접어 둬요 */}
      <div className="panel tier-hero">
        <div className="tier-hero-top">
          <div>
            <div className="hero-k">시즌 티어 · {seasonText(season, snap.today)}</div>
            <div className="tier-hero-name">{scores[0] ? scores[0].tier.name : "–"}</div>
            {scores[0] && <div className="hero-k">가장 높은 분야 {scores[0].area.name}</div>}
          </div>
          <div style={{ textAlign: "right" }}>
            <div className="hero-k">시즌 합계</div>
            <div className="hero-num digit">
              <CountUp value={total} />
              <small>점</small>
            </div>
          </div>
        </div>
        {seasonHist.length >= 2 && (
          <Lines
            labels={seasonHist.map((p) => fmtDay(p.date))}
            series={[
              {
                label: "시즌 합계",
                color: "var(--panel-ink)",
                values: seasonHist.map((p) => Object.values(p.scores!).reduce((s, v) => s + v, 0)),
              },
            ]}
          />
        )}
        <details className="hero-more">
          <summary>점수 매기는 법</summary>
          <p>분야 {scores.length}개를 따로 매기고 분기마다 0점부터 다시 시작해요. 할 일 S1 5점 · S2 10점 · S3 20점 · S5 40점 · S8 80점, 폴더를 다 끝내면 100점, 업로드 40점이에요.</p>
        </details>
      </div>
      <div className="tier-cards" style={{ margin: "12px 0" }}>
        {scores.map((s) => (
          <TierCard key={s.area.id} s={s} last={lastScores.get(s.area.id)} gain={weekAgo?.scores ? s.score - (weekAgo.scores[s.area.id] ?? 0) : null} />
        ))}
      </div>

      {/* 그래프는 "이번 달"과 "흐름" 두 묶음 */}
      <div className="seg" role="tablist" aria-label="그래프 묶음" style={{ marginBottom: 12 }}>
        <button role="tab" aria-selected={group === "month"} className={group === "month" ? "on" : ""} onClick={() => setGroup("month")}>
          이번 달
        </button>
        <button role="tab" aria-selected={group === "flow"} className={group === "flow" ? "on" : ""} onClick={() => setGroup("flow")}>
          흐름
        </button>
      </div>

      {group === "month" && (
        <div className="view" key="month">
          <div className="card">
            <h2>
              <span>
                <button className="btn small ghost" aria-label="지난달" onClick={() => setMonth(shiftMonth(month, -1))}>
                  ‹
                </button>{" "}
                {+month.slice(5, 7)}월 한눈에{" "}
                <button className="btn small ghost" aria-label="다음 달" disabled={month >= monthKey(snap.today)} onClick={() => setMonth(shiftMonth(month, 1))}>
                  ›
                </button>
              </span>
              <small>{month.slice(0, 4)}년</small>
            </h2>
            <div className="donuts">
              <Donut value={sum.assigned} max={sum.assigned} label="배정" color="var(--muted)" />
              <Donut value={sum.done} max={sum.assigned} label="완료" sub={sum.assigned ? `${Math.round((sum.done / sum.assigned) * 100)}%` : undefined} />
              <Donut value={sum.postponed} max={sum.assigned} label="연기" color="var(--amber)" sub={sum.late ? `늦은 완료 ${sum.late}` : undefined} />
            </div>
          </div>
          <div className="grid two" style={{ marginTop: 12 }}>
            <div className="card">
              <h2>
                분야별 {+month.slice(5, 7)}월 <small>끝낸 일</small>
              </h2>
              {areas.length === 0 ? (
                <div className="empty">분야가 없어요.</div>
              ) : (
                <HBars
                  rows={areas.map((a) => ({
                    label: a.area.name,
                    value: a.done,
                  }))}
                />
              )}
            </div>
          </div>
        </div>
      )}
      {group === "flow" && (
        <div className="view" key="flow">
          <div className="grid two" style={{ marginTop: 12 }}>
            <div className="card">
              <h2>
                날짜별 상태 <small>하루 한 번 기록</small>
              </h2>
              {h.length >= 2 ? (
                <Lines
                  labels={h.map((p) => fmtDay(p.date))}
                  series={[
                    {
                      label: "보관함",
                      color: "var(--faint)",
                      values: h.map((p) => p.inbox),
                    },
                    {
                      label: "할 일",
                      color: "var(--muted)",
                      values: h.map((p) => p.todo),
                    },
                    {
                      label: "진행 중",
                      color: "var(--blue)",
                      values: h.map((p) => p.doing),
                    },
                    {
                      label: "막힘",
                      color: "var(--amber)",
                      values: h.map((p) => p.blocked),
                    },
                    {
                      label: "기한초과",
                      color: "var(--red)",
                      values: h.map((p) => p.overdue),
                    },
                  ]}
                />
              ) : (
                <div className="empty">이 그래프는 지난 기록이 없어서 {h[0] ? fmtDay(h[0].date) : "오늘"}부터 하루에 한 점씩 쌓여요. 내일부터 선이 보여요.</div>
              )}
            </div>
            <div className="card">
              <h2>
                끝낸 일 크기 <small>주별</small>
              </h2>
              <Bars
                labels={sizes.map((w) => fmtDay(w.week))}
                stacks={SIZE_STACK.map((k) => ({
                  label: k === "none" ? "크기 없음" : SIZE_LABEL[k],
                  color: SIZE_COLOR[k],
                  values: sizes.map((w) => w.counts[k]),
                }))}
                highlight={sizes.length - 1}
              />
            </div>
            <div className="card">
              <h2>
                습관 달성률 <small>주별</small>
              </h2>
              <Lines
                labels={habit.map((w) => fmtDay(w.week))}
                series={[
                  {
                    label: "달성률",
                    color: "var(--green)",
                    values: habit.map((w) => Math.round(w.pct)),
                  },
                ]}
                max={100}
                unit="%"
              />
            </div>
            <div className="card">
              <h2>
                마감 지킨 비율 <small>{lastKeep ? `최근 ${Math.round(lastKeep.pct!)}%` : "주별"}</small>
              </h2>
              <Bars
                labels={keep.map((k) => fmtDay(k.week))}
                stacks={[
                  {
                    label: "지킨 비율",
                    color: "var(--green)",
                    values: keep.map((k) => Math.round(k.pct ?? 0)),
                  },
                ]}
                max={100}
                unit="%"
                highlight={keep.length - 1}
              />
              <div className="muted" style={{ fontSize: 12 }}>
                그 주에 처음 잡은 마감 안에 끝낸 비율이에요.
              </div>
            </div>
            <div className="card">
              <h2>
                1년 잔디 <small>하루에 끝낸 일 · 1년 {year.reduce((s, c) => s + c.value, 0)}개</small>
              </h2>
              <Heatmap cells={year} label="끝낸 일 잔디" />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
