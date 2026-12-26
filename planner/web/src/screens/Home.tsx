// 홈: 열자마자 그래프. 위에서부터 큰 숫자+30일 그래프 → 지표 4칸 → 프로젝트 진행률 → 오늘 할 일.
import {
  computeProgress,
  deadlineKeepWeekly,
  doneYear,
  habitStreak,
  habitWeeklyRate,
  hiddenBig,
  isOverdue,
  monthSummary,
  nowList,
  progressDeltaToday,
  projectFolders,
} from "../../../shared/analytics";
import { ENERGIES, type Energy } from "../../../shared/types";
import { monthKey } from "../../../shared/dates";
import { Area } from "../charts";
import { CountUp, fmtDay, HabitToggles, Icon, TaskRow } from "../ui";
import type { ScreenProps } from "../App";
import { seasonOf, seasonScores, tierOf } from "../../../shared/tier";
import { seasonText, TierBadge, TierRows } from "../tier";

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

function Change({ v, unit = "", good = "up" }: { v: number; unit?: string; good?: "up" | "down" }) {
  if (v === 0) return <span className="chg flat">― 그대로</span>;
  const better = good === "up" ? v > 0 : v < 0;
  return (
    <span className={`chg ${better ? "up" : "bad"}`}>
      {v > 0 ? "▲" : "▼"} {Math.abs(Math.round(v * 10) / 10)}
      {unit}
    </span>
  );
}

function Tile({ label, children, spark, color, foot, onClick }: { label: string; children: React.ReactNode; spark: (number | null)[]; color: string; foot: React.ReactNode; onClick?: () => void }) {
  return (
    <button className="card tile" onClick={onClick}>
      <div className="label">{label}</div>
      <div className="tnum">{children}</div>
      <Area values={spark} width={160} height={44} color={color} label={label} baseline={false} />
      <div className="tfoot">{foot}</div>
    </button>
  );
}

export function Home({ snap, store, openTask, openCapture, go }: ScreenProps) {
  const { tasks, today, days, history } = snap;

  // 맨 위: 30일 끝낸 일
  const daily = doneYear(tasks, today).slice(-30);
  const doneToday = daily[daily.length - 1]?.value ?? 0;
  const thisWeek = sum(daily.slice(-7).map((d) => d.value));
  const lastWeek = sum(daily.slice(-14, -7).map((d) => d.value));
  const total30 = sum(daily.map((d) => d.value));
  const best = Math.max(0, ...daily.map((d) => d.value));

  // 지표 4칸
  const streak = habitStreak(days, today);
  const habitRate = habitWeeklyRate(days, today, 12);
  const habitNow = habitRate[habitRate.length - 1]?.pct ?? 0;
  const habitPrev = habitRate[habitRate.length - 2]?.pct ?? 0;
  const keep = deadlineKeepWeekly(tasks, today, 8);
  const keepLast = [...keep].reverse().find((k) => k.pct !== null);
  const season = seasonOf(today);
  const scores = seasonScores(snap, season);
  const seasonTotal = sum(scores.map((x) => x.score));
  const hist = history.slice(-30);
  const seasonSpark = [...hist.map((h) => (h.scores ? sum(Object.values(h.scores)) : null)), seasonTotal];
  const weekAgo = hist.length >= 7 && hist[hist.length - 7].scores ? sum(Object.values(hist[hist.length - 7].scores!)) : null;
  const overdueNow = tasks.filter((t) => isOverdue(t, today)).length;
  const overdueSpark = [...hist.map((h) => h.overdue), overdueNow];
  const overdueWeekAgo = hist.length >= 7 ? hist[hist.length - 7].overdue : null;
  const top = [...scores].sort((a, b) => b.score - a.score)[0];

  // 프로젝트 진행률
  const delta = progressDeltaToday(snap.folders, tasks, today);
  const prog = new Map(computeProgress(snap.folders, tasks, today).map((p) => [p.folderId, p]));
  const projects = projectFolders(snap.folders, tasks)
    .map((f) => ({ f, p: prog.get(f.id)! }))
    .filter(({ p }) => p.pct !== null && p.pct < 1)
    .sort((a, b) => Number(b.p.late || b.p.behind) - Number(a.p.late || a.p.behind) || (b.p.pct ?? 0) - (a.p.pct ?? 0))
    .slice(0, 4);

  // 오늘
  const energy = days.find((d) => d.date === today)?.energy ?? null;
  const low = energy === "저전력";
  const now = nowList(tasks, today, 3, energy);
  const month = monthSummary(tasks, monthKey(today));
  const monthMax = Math.max(1, month.assigned, month.done + month.postponed);

  return (
    <div className="home">
      <section className="card hero">
        <div className="hero-top">
          <div>
            <div className="label">오늘 끝낸 일</div>
            <div className="hero-num">
              <CountUp value={doneToday} />
              <small>개</small>
            </div>
          </div>
          <div className="hero-side">
            <div className="label">이번 주</div>
            <div className="hero-week">
              <CountUp value={thisWeek} />
            </div>
            <Change v={thisWeek - lastWeek} unit="개" />
          </div>
        </div>
        <Area values={daily.map((d) => d.value)} height={92} label="최근 30일 끝낸 일" />
        <div className="hero-foot">
          <span>{fmtDay(daily[0]?.day ?? today)}</span>
          <span>
            30일 {total30}개 · 최고 {best}개
          </span>
          <span>오늘</span>
        </div>
      </section>

      <div className="tiles">
        <Tile label="습관 연속" color="var(--green)" spark={habitRate.map((h) => h.pct)} foot={<><Change v={habitNow - habitPrev} unit="%p" /> 이번 주 {Math.round(habitNow)}%</>} onClick={() => go("habits")}>
          <CountUp value={streak} />
          <small>일</small>
        </Tile>
        <Tile label="시즌 점수" color="var(--accent)" spark={seasonSpark} foot={<>{weekAgo !== null ? <Change v={seasonTotal - weekAgo} unit="점" /> : <span className="chg flat">7일 전 기록 없음</span>} {top && <TierBadge t={tierOf(top.score)} />}</>} onClick={() => go("stats")}>
          <CountUp value={seasonTotal} />
          <small>점</small>
        </Tile>
        <Tile label="마감 지킨 비율" color="var(--blue)" spark={keep.map((k) => k.pct)} foot={keepLast ? <span className="chg flat">지난 {keep.filter((k) => k.pct !== null).length}주 추이</span> : <span className="chg flat">마감 있던 일이 없어요</span>} onClick={() => go("stats")}>
          {keepLast?.pct != null ? <CountUp value={Math.round(keepLast.pct)} /> : "–"}
          <small>%</small>
        </Tile>
        <Tile label="밀린 일" color={overdueNow > 0 ? "var(--red)" : "var(--sage)"} spark={overdueSpark} foot={overdueWeekAgo !== null ? <Change v={overdueNow - overdueWeekAgo} unit="개" good="down" /> : <span className="chg flat">마감 지난 할 일</span>} onClick={() => go("manage")}>
          <CountUp value={overdueNow} />
          <small>개</small>
        </Tile>
      </div>

      <section className="card">
        <h2>
          <span>
            프로젝트 진행률 <small>오늘 +{Math.round(delta * 10) / 10}%p</small>
          </span>
          <button className="btn small ghost" onClick={() => go("projects")}>
            전체
          </button>
        </h2>
        {projects.length === 0 && <div className="empty">진행 중인 프로젝트가 없어요.</div>}
        <div className="prog-rows">
          {projects.map(({ f, p }) => (
            <div key={f.id} className="prog-row">
              <div className="prog-name">
                {f.name}
                {p.late ? <span className="tag red">늦음</span> : p.behind ? <span className="tag amber">계획보다 느림</span> : null}
              </div>
              <div className="prog-pct">
                <CountUp value={Math.round((p.pct ?? 0) * 100)} />
                <small>%</small>
              </div>
              <div className="bar prog-bar">
                <i style={{ width: `${(p.pct ?? 0) * 100}%` }} />
                {p.planned !== null && <b style={{ left: `${p.planned * 100}%` }} title="계획대로라면 여기" />}
              </div>
              <div className="prog-meta">
                {p.done}/{p.total}
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid two">
        <div className="stack">
          <section className={`card energy-card${low ? " low" : ""}`}>
            <h2>
              오늘 에너지 <small>고르면 지금 할 것이 맞춰져요</small>
            </h2>
            <div className="energy" role="radiogroup" aria-label="오늘 에너지">
              {ENERGIES.map((e) => (
                <button key={e} role="radio" aria-checked={energy === e} className={energy === e ? "on" : ""} data-e={e} onClick={() => store.saveReview({ energy: energy === e ? null : (e as Energy) })}>
                  <span className="dots" aria-hidden="true">
                    {e === "풀" ? "●●●" : e === "보통" ? "●●○" : "●○○"}
                  </span>
                  {e}
                </button>
              ))}
            </div>
            {low && (
              <div className="rest-note">
                오늘은 쉬어도 돼요. 작은 일만 남겼고, 습관은 물·영어만 하면 연속 기록이 이어져요.
                {hiddenBig(tasks) > 0 && <span className="muted"> 큰 일 {hiddenBig(tasks)}개는 내일 다시 보여 줄게요.</span>}
              </div>
            )}
          </section>

          <section className="card">
            <h2>
              지금 할 것 <small>{low ? "작은 일만" : energy === "풀" ? "큰 일 먼저" : "3개까지"}</small>
            </h2>
            {now.length === 0 && <div className="empty">{low ? "작은 일이 없어요. 오늘은 습관만 챙겨도 충분해요." : '지금 할 것이 비어 있어요. 할 일을 눌러 "지금 할 것에 넣기"를 고르면 여기 떠요.'}</div>}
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
          </section>

          <button className="capture" onClick={openCapture}>
            <Icon name="clip" /> 떠오른 것 붙여넣기 · 수집
            {store.outbox > 0 && <span className="tag amber" style={{ marginLeft: 8 }}>보낼 것 {store.outbox}줄</span>}
          </button>

          <section className="card">
            <h2>
              오늘 습관 <small>5개 중 3개 이상이면 연속에 들어가요</small>
            </h2>
            <HabitToggles snap={snap} store={store} />
          </section>
        </div>

        <div className="stack">
          <section className="card">
            <h2>
              이번 달 <small>배정·완료·연기</small>
            </h2>
            <div className="month-row">
              {[
                { k: "배정", v: month.assigned, c: "var(--line-2)" },
                { k: "완료", v: month.done, c: "var(--green)" },
                { k: "연기", v: month.postponed, c: "var(--amber)" },
              ].map((m) => (
                <div key={m.k} className="month-cell">
                  <div className="label">{m.k}</div>
                  <div className="mnum">
                    <CountUp value={m.v} />
                  </div>
                  <div className="bar thin">
                    <i style={{ width: `${(m.v / monthMax) * 100}%`, background: m.c }} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <h2>
              <span>
                시즌 티어 <small>{seasonText(season, today)}</small>
              </span>
              <button className="btn small ghost" onClick={() => go("stats")}>
                자세히
              </button>
            </h2>
            {scores.length ? <TierRows scores={scores.slice(0, 5)} /> : <div className="empty">분야가 없어요.</div>}
          </section>
        </div>
      </div>
    </div>
  );
}
