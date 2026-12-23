import { useEffect, useState } from "react";
import type { Review as R, Task } from "./types";
import { dayKey, doneDay, parseDay } from "./logic";

interface Props {
  reviews: R[];
  tasks: Task[];
  today: Date;
  onSave: (kind: R["kind"], period: string, body: string) => void;
}

const PROMPTS = ["오늘 잘한 것", "아쉬운 것", "내일 한 걸음"];

export function Review({ reviews, tasks, today, onSave }: Props) {
  const tk = dayKey(today);
  const mine = reviews.find((r) => r.kind === "day" && r.period_start === tk);
  const [lines, setLines] = useState<string[]>(["", "", ""]);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const parts = (mine?.body ?? "").split("\n");
    setLines([0, 1, 2].map((i) => parts[i] ?? ""));
  }, [mine?.body]);

  const doneToday = tasks.filter((t) => doneDay(t) === tk);
  const past = reviews.filter((r) => r.kind === "day" && r.period_start !== tk).slice(0, 6);

  return (
    <section className="glass review" aria-label="오늘 회고">
      <div className="row-between"><h2 className="h">세 줄 회고</h2><span className="meta">오늘 끝낸 일 {doneToday.length}개</span></div>
      <form onSubmit={(e) => { e.preventDefault(); onSave("day", tk, lines.join("\n")); setSaved(true); setTimeout(() => setSaved(false), 1800); }}>
        {PROMPTS.map((p, i) => (
          <label className="field" key={p}>
            <span>{p}</span>
            <input value={lines[i]} onChange={(e) => setLines(lines.map((x, j) => (j === i ? e.target.value : x)))} />
          </label>
        ))}
        <button className="btn primary">{saved ? "저장했어요" : "회고 저장"}</button>
      </form>
      {past.length > 0 && (
        <div className="past">
          <div className="eyebrow">지난 회고</div>
          {past.map((r) => {
            const d = parseDay(r.period_start);
            return (
              <div className="past-row" key={r.id}>
                <span className="meta">{d.getMonth() + 1}/{d.getDate()}</span>
                <span>{(r.body ?? "").split("\n").filter(Boolean).join(" · ")}</span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
