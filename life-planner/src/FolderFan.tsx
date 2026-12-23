import { useMemo } from "react";
import type { Folder, Task } from "./types";
import { folderProgress, isBehind } from "./logic";

interface Props {
  folders: Folder[];
  all: Folder[];
  tasks: Task[];
  selected: string | null;
  onSelect: (id: string) => void;
  today: Date;
  compact?: boolean;
}

/** Project folders fanned out in 3D; the chosen one comes forward and glows. */
export function FolderFan({ folders, all, tasks, selected, onSelect, today, compact }: Props) {
  const sel = Math.max(0, folders.findIndex((f) => f.id === selected));
  const W = compact ? 96 : 132;
  const near = compact ? 82 : 118;
  const reach = compact ? 70 : 182;
  const maxA = Math.max(sel, folders.length - 1 - sel);
  const step = Math.min(compact ? 26 : 40, reach / Math.max(1, maxA - 1));
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of tasks) if (t.folder_id && t.state !== "done") m.set(t.folder_id, (m.get(t.folder_id) ?? 0) + 1);
    return m;
  }, [tasks]);

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowRight" && sel < folders.length - 1) onSelect(folders[sel + 1].id);
    if (e.key === "ArrowLeft" && sel > 0) onSelect(folders[sel - 1].id);
  }

  return (
    <div className={`fan ${compact ? "compact" : ""}`} onKeyDown={onKey}>
      {folders.map((f, i) => {
        const d = i - sel;
        const a = Math.abs(d);
        const s = Math.sign(d);
        const tx = d === 0 ? 0 : s * (near + (a - 1) * step);
        const ry = d === 0 ? 0 : -s * 58;
        const tz = d === 0 ? (compact ? 50 : 70) : -a * 14;
        const p = folderProgress(f, all, tasks, today);
        return (
          <button
            key={f.id}
            className={`folder ${d === 0 ? "on" : ""} ${isBehind(p) ? "late" : ""}`}
            style={{ width: W, transform: `translateX(${tx}px) translateZ(${tz}px) rotateY(${ry}deg)`, zIndex: 100 - a, marginLeft: -W / 2 }}
            onClick={() => onSelect(f.id)}
            aria-pressed={d === 0}
            aria-label={`${f.name} 폴더`}
          >
            <span className="folder-top">할 일 {counts.get(f.id) ?? 0}{d === 0 ? <span aria-hidden="true">↗</span> : null}</span>
            {d === 0 && <span className="num folder-pct">{p.pct ?? "–"}<small>%</small></span>}
            <span className="folder-name">{f.name}</span>
          </button>
        );
      })}
    </div>
  );
}
