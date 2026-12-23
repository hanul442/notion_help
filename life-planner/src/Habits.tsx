import type { Habit, HabitLog } from "./types";
import { addDays, dayKey, weekStart } from "./logic";

interface Props {
  habits: Habit[];
  logs: HabitLog[];
  today: Date;
  onToggle: (habitId: string, day: string) => void;
}

const WD = ["월", "화", "수", "목", "금", "토", "일"];

export function Habits({ habits, logs, today, onToggle }: Props) {
  const start = weekStart(today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const tk = dayKey(today);
  const has = (h: string, d: string) => logs.some((l) => l.habit_id === h && l.day === d);
  const active = habits.filter((h) => h.active);
  const todayDone = active.filter((h) => has(h.id, tk)).length;

  return (
    <section className="glass habits" aria-label="습관">
      <div className="row-between">
        <h2 className="h">습관</h2>
        <span className="meta">오늘 {todayDone} / {active.length}</span>
      </div>
      <div className="habit-grid" role="table" aria-label="이번 주 습관">
        <div className="habit-row head" role="row">
          <span role="columnheader" />
          {days.map((d, i) => <span role="columnheader" key={i} className={dayKey(d) === tk ? "today" : ""}>{WD[i]}</span>)}
        </div>
        {active.map((h) => {
          const n = days.filter((d) => has(h.id, dayKey(d))).length;
          return (
            <div className="habit-row" role="row" key={h.id}>
              <span className="habit-name" role="rowheader">{h.name}<small>{n}/{h.per_week}</small></span>
              {days.map((d) => {
                const k = dayKey(d);
                const on = has(h.id, k);
                const future = k > tk;
                return (
                  <button key={k} role="cell" disabled={future} className={`dot ${on ? "on" : ""} ${k === tk ? "today" : ""}`} aria-pressed={on}
                    aria-label={`${h.name} ${d.getMonth() + 1}월 ${d.getDate()}일 ${on ? "했음" : "안 함"}`} onClick={() => onToggle(h.id, k)} />
                );
              })}
            </div>
          );
        })}
      </div>
    </section>
  );
}
