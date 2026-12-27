// 홈: 덜어낸 첫 화면. 큰 숫자 하나와 30일 선, 숫자 셋, 지금 할 것, 습관, 진행 중인 프로젝트만.
import { computeProgress, doneYear, habitStreak, hiddenBig, isOverdue, nowList, projectFolders } from "../../../shared/analytics";
import { ENERGIES, type Energy } from "../../../shared/types";
import { Area } from "../charts";
import { CountUp, HabitToggles, TaskRow } from "../ui";
import type { ScreenProps } from "../App";
import { seasonOf, seasonScores, tierOf } from "../../../shared/tier";

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

export function Home({ snap, store, openTask, openCapture, go }: ScreenProps) {
  const { tasks, today, days } = snap;

  const daily = doneYear(tasks, today).slice(-30);
  const doneToday = daily[daily.length - 1]?.value ?? 0;
  const thisWeek = sum(daily.slice(-7).map((d) => d.value));
  const lastWeek = sum(daily.slice(-14, -7).map((d) => d.value));
  const diff = thisWeek - lastWeek;

  const streak = habitStreak(days, today);
  const scores = seasonScores(snap, seasonOf(today));
  const seasonTotal = sum(scores.map((x) => x.score));
  const best = [...scores].sort((a, b) => b.score - a.score)[0];
  const overdue = tasks.filter((t) => isOverdue(t, today)).length;

  const energy = days.find((d) => d.date === today)?.energy ?? null;
  const low = energy === "저전력";
  const now = nowList(tasks, today, 3, energy);

  const prog = new Map(computeProgress(snap.folders, tasks, today).map((p) => [p.folderId, p]));
  const projects = projectFolders(snap.folders, tasks)
    .map((f) => ({ f, p: prog.get(f.id)! }))
    .filter(({ p }) => p.pct !== null && p.pct < 1)
    .sort((a, b) => (b.p.pct ?? 0) - (a.p.pct ?? 0))
    .slice(0, 3);

  return (
    <div className="calm">
      <section className="lede" aria-label="오늘 끝낸 일">
        <div className="eyebrow">오늘 끝낸 일</div>
        <div className="lede-num">
          <CountUp value={doneToday} />
        </div>
        <div className="lede-line">
          이번 주 {thisWeek}개{diff !== 0 && <span className={diff > 0 ? "up" : "faint"}> · 지난주보다 {Math.abs(diff)}개 {diff > 0 ? "더" : "덜"}</span>}
        </div>
        <div className="lede-chart">
          <Area values={daily.map((d) => d.value)} width={320} height={64} baseline={false} label="최근 30일 끝낸 일" />
          <div className="lede-axis">
            <span>30일 전</span>
            <span>오늘</span>
          </div>
        </div>
      </section>

      <div className="trio">
        <button onClick={() => go("habits")}>
          <span className="trio-k">습관 연속</span>
          <span className="trio-v">
            <CountUp value={streak} />
            <small>일</small>
          </span>
        </button>
        <button onClick={() => go("stats")}>
          <span className="trio-k">시즌</span>
          <span className="trio-v">
            <CountUp value={seasonTotal} />
            <small>점</small>
          </span>
          {best && <span className="trio-note" style={{ color: tierOf(best.score).color }}>{tierOf(best.score).name}</span>}
        </button>
        <button onClick={() => go("manage")}>
          <span className="trio-k">밀린 일</span>
          <span className={`trio-v${overdue > 0 ? " wine" : ""}`}>
            <CountUp value={overdue} />
            <small>개</small>
          </span>
        </button>
      </div>

      <section className="plain">
        <header>
          <h2>지금 할 것</h2>
          <div className="energy-mini" role="radiogroup" aria-label="오늘 에너지">
            {ENERGIES.map((e) => (
              <button key={e} role="radio" aria-checked={energy === e} className={energy === e ? "on" : ""} onClick={() => store.saveReview({ energy: energy === e ? null : (e as Energy) })}>
                {e}
              </button>
            ))}
          </div>
        </header>
        {low && (
          <p className="rest-note">
            오늘은 쉬어도 돼요. 작은 일만 남겼어요{hiddenBig(tasks) > 0 ? `, 큰 일 ${hiddenBig(tasks)}개는 내일로` : ""}.
          </p>
        )}
        {now.length === 0 && <div className="empty">{low ? "남은 작은 일이 없어요." : "비어 있어요. 할 일을 눌러 지금 할 것에 넣으면 여기 떠요."}</div>}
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
                <button className="link-btn" onClick={() => store.patchTask(task.id, { now: true })}>
                  넣기
                </button>
              ) : null
            }
          />
        ))}
        <button className="quiet" onClick={openCapture}>
          + 떠오른 것 적기{store.outbox > 0 && <span className="faint"> · 보낼 것 {store.outbox}줄</span>}
        </button>
      </section>

      <section className="plain">
        <header>
          <h2>습관</h2>
        </header>
        <HabitToggles snap={snap} store={store} />
      </section>

      {projects.length > 0 && (
        <section className="plain">
          <header>
            <h2>진행 중</h2>
            <button className="link-btn" onClick={() => go("projects")}>
              전체
            </button>
          </header>
          {projects.map(({ f, p }) => (
            <div key={f.id} className="pline">
              <span className="pline-name">{f.name}</span>
              <span className="pline-pct">
                <CountUp value={Math.round((p.pct ?? 0) * 100)} />%
              </span>
              <span className="pline-bar">
                <i style={{ width: `${(p.pct ?? 0) * 100}%` }} />
              </span>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
