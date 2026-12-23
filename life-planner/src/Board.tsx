import { useState } from "react";
import type { Energy, Folder, Task, TaskState } from "./types";
import { addDays, dayKey, doneDay, dueLabel, parseDay, sortForEnergy } from "./logic";

type Range = "today" | "week" | "all";

interface Props {
  tasks: Task[];
  folders: Folder[];
  energy: Energy;
  today: Date;
  onOpen: (id: string) => void;
  onMove: (id: string, s: TaskState) => void;
}

const COLS: { key: TaskState; name: string }[] = [
  { key: "todo", name: "할 일" },
  { key: "doing", name: "진행 중" },
  { key: "blocked", name: "막힘" },
  { key: "done", name: "끝냄" },
];

export function Board({ tasks, folders, energy, today, onOpen, onMove }: Props) {
  const [range, setRange] = useState<Range>("week");
  const [drag, setDrag] = useState<string | null>(null);
  const tk = dayKey(today);
  const limit = range === "today" ? today : range === "week" ? addDays(today, 7) : null;
  const folderName = new Map(folders.map((f) => [f.id, f.name]));
  // Only leaf tasks go on the board; a parent with open children shows through them.
  const leaves = tasks.filter((t) => !tasks.some((c) => c.parent_id === t.id));
  const inRange = (t: Task) => {
    if (t.state === "done") return doneDay(t) === tk;
    if (t.state !== "todo") return true;
    if (!limit) return true;
    return !!t.due && parseDay(t.due) <= limit;
  };
  const shown = leaves.filter(inRange);
  const doneToday = shown.filter((t) => t.state === "done").length;
  const dueToday = leaves.filter((t) => t.state !== "done" && t.due === tk).length;

  return (
    <section className="glass board" aria-label="할 일 보드">
      <div className="row-between">
        <h2 className="h">할 일 보드</h2>
        <span className="meta">{energy === "high" ? "에너지 가득 · 큰 일 먼저" : energy === "low" ? "쉬엄쉬엄 · 잔잔한 일 먼저" : "보통 · 마감 순"}</span>
      </div>
      <div className="chips" role="tablist" aria-label="기간">
        {([["today", "오늘까지"], ["week", "7일 안"], ["all", "전체"]] as [Range, string][]).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={range === k} className={`chip ${range === k ? "on" : ""}`} onClick={() => setRange(k)}>{label}</button>
        ))}
        {dueToday > 0 && <span className="chip warn">오늘 마감 {dueToday}</span>}
      </div>
      <div className="cols">
        {COLS.map((c) => {
          const list = shown.filter((t) => t.state === c.key);
          const ordered = c.key === "todo" ? sortForEnergy(list, energy) : list;
          return (
            <div
              key={c.key}
              className={`col ${c.key === "done" ? "done-col" : ""}`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => { if (drag) onMove(drag, c.key); setDrag(null); }}
            >
              <div className="col-head"><span>{c.name}</span><span className="count">{list.length}</span></div>
              <div className="col-body">
                {ordered.map((t) => (
                  <article
                    key={t.id}
                    className={`card ${t.state === "done" ? "is-done" : ""}`}
                    draggable
                    onDragStart={() => setDrag(t.id)}
                    onClick={() => onOpen(t.id)}
                    tabIndex={0}
                    onKeyDown={(e) => { if (e.key === "Enter") onOpen(t.id); }}
                  >
                    <div className="card-folder">{t.folder_id ? folderName.get(t.folder_id) : "폴더 없음"}</div>
                    <div className="card-title">{t.title}</div>
                    {t.state === "blocked" && t.blocked_note && <div className="card-note">{t.blocked_note}</div>}
                    <div className="card-foot">
                      {t.due && t.state !== "done" && <span className={`tag ${t.due <= tk ? "warn" : ""}`}>{dueLabel(t.due, today)}</span>}
                      {t.size && <span className="tag">{t.size.toUpperCase()}</span>}
                    </div>
                  </article>
                ))}
                {list.length === 0 && <div className="col-empty">{c.key === "done" ? "오늘 끝낸 일이 여기 쌓여요" : "비어 있어요"}</div>}
              </div>
              {c.key === "done" && (
                <div className="done-sum">
                  <div className="meta">오늘 끝낸 일</div>
                  <div className="num mid">{doneToday}</div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
