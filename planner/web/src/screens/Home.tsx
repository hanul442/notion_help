// 홈: 가운데 물이 차오르는 원(누르면 25분 집중), 위에 숫자 셋, 지금 할 것·습관, 세이지 패널에 30일 흐름과 진행 중 프로젝트.
import { computeProgress, doneYear, habitStreak, hiddenBig, isDone, isOpen, isOverdue, nowList, projectFolders } from "../../../shared/analytics";
import { ENERGIES, type Energy } from "../../../shared/types";
import { Area } from "../charts";
import { CountUp, HabitToggles, Icon, TaskRow } from "../ui";
import { Orb } from "../orb";
import type { ScreenProps } from "../App";
import { seasonOf, seasonScores, tierOf } from "../../../shared/tier";

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

export function Home({ snap, store, openTask, openCapture, go }: ScreenProps) {
  const { tasks, today, days } = snap;

  const daily = doneYear(tasks, today).slice(-30);
  const thisWeek = sum(daily.slice(-7).map((d) => d.value));
  const lastWeek = sum(daily.slice(-14, -7).map((d) => d.value));
  const diff = thisWeek - lastWeek;

  const streak = habitStreak(days, today);
  const scores = seasonScores(snap, seasonOf(today));
  const seasonTotal = sum(scores.map((x) => x.score));
  const best = [...scores].sort((a, b) => b.score - a.score)[0];
  const overdue = tasks.filter((t) => isOverdue(t, today)).length;

  // 오늘 진행률: 오늘 끝낸 일 ÷ (오늘 끝낸 일 + 지금 할 것·오늘까지인 안 끝난 일). 습관 폴더 할 일은 빼요.
  const habitFolder = new Set(snap.folders.filter((f) => f.habits).map((f) => f.id));
  const plain = tasks.filter((t) => !habitFolder.has(t.folderId ?? ""));
  const doneToday = plain.filter((t) => isDone(t) && t.completedAt === today).length;
  const dueToday = plain.filter((t) => isOpen(t) && (t.now || (t.deadline !== null && t.deadline <= today))).length;

  const energy = days.find((d) => d.date === today)?.energy ?? null;
  const low = energy === "저전력";
  const now = nowList(tasks, today, 3, energy);

  const prog = new Map(computeProgress(snap.folders, tasks, today).map((p) => [p.folderId, p]));
  const projects = projectFolders(snap.folders, tasks)
    .map((f) => ({ f, p: prog.get(f.id)! }))
    .filter(({ p }) => p.pct !== null && p.pct < 1)
    .sort((a, b) => (b.p.pct ?? 0) - (a.p.pct ?? 0))
    .slice(0, 3);
  const weekStart = daily[daily.length - 7]?.day ?? today;
  const focusWeek = (snap.focus ?? []).filter((f) => f.date >= weekStart).reduce((s, f) => s + f.minutes, 0);

  return (
    <div className="home">
      <div className="tiles home-tiles">
        <button className="tile" onClick={() => go("habits")}>
          <span className="tile-k">습관 연속</span>
          <span className="digit tile-v">
            <CountUp value={streak} />
            <small>일</small>
          </span>
        </button>
        <button className="tile" onClick={() => go("stats")}>
          <span className="tile-k">
            시즌{best ? <b style={{ color: tierOf(best.score).color }}> {tierOf(best.score).name}</b> : null}
          </span>
          <span className="digit tile-v">
            <CountUp value={seasonTotal} />
            <small>점</small>
          </span>
        </button>
        <button className="tile" onClick={() => go("manage")}>
          <span className="tile-k">밀린 일</span>
          <span className={`digit tile-v${overdue > 0 ? " bad" : ""}`}>
            <CountUp value={overdue} />
            <small>개</small>
          </span>
        </button>
      </div>

      <div className="home-orb">
        <Orb snap={snap} store={store} done={doneToday} planned={doneToday + dueToday} />
      </div>

      <section className="card home-now">
        <header className="card-head">
          <h2>지금 할 것</h2>
          <div className="pills small" role="radiogroup" aria-label="오늘 에너지">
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
                <button className="pill tiny" onClick={() => store.patchTask(task.id, { now: true })}>
                  넣기
                </button>
              ) : null
            }
          />
        ))}
        <button className="quiet" onClick={openCapture}>
          <Icon name="plus" size={16} /> 떠오른 것 적기{store.outbox > 0 && <span className="faint"> · 보낼 것 {store.outbox}줄</span>}
        </button>
      </section>

      <section className="card home-habits">
        <header className="card-head">
          <h2>습관</h2>
        </header>
        <HabitToggles snap={snap} store={store} />
      </section>

      <section className="panel home-flow" aria-label="최근 30일">
        <header className="card-head">
          <h2>최근 30일</h2>
          <span className="pill glassy">끝낸 일</span>
        </header>
        <Area values={daily.map((d) => d.value)} width={320} height={86} baseline={false} color="var(--panel-ink)" label="최근 30일 끝낸 일" />
        <div className="panel-stats">
          <div>
            <span>이번 주</span>
            <b className="digit">
              <CountUp value={thisWeek} />
            </b>
          </div>
          <div>
            <span>지난주보다</span>
            <b className="digit">
              {diff > 0 ? "+" : diff < 0 ? "-" : ""}
              <CountUp value={Math.abs(diff)} />
            </b>
          </div>
          <div>
            <span>집중</span>
            <b className="digit">
              <CountUp value={focusWeek} />
              <small>분</small>
            </b>
          </div>
        </div>
        {projects.length > 0 && (
          <div className="panel-list">
            {projects.map(({ f, p }) => (
              <div key={f.id} className="pline">
                <span className="pline-name">{f.name}</span>
                <span className="digit pline-pct">
                  <CountUp value={Math.round((p.pct ?? 0) * 100)} />%
                </span>
                <span className="pline-bar">
                  <i style={{ width: `${(p.pct ?? 0) * 100}%` }} />
                </span>
              </div>
            ))}
          </div>
        )}
        <button className="pill ink wide" onClick={() => go("projects")}>
          프로젝트 보기 <Icon name="out" size={14} />
        </button>
      </section>
    </div>
  );
}
