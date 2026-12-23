import type { Folder, Task } from "./types";
import { dueLabel, folderProgress, isBehind, shortDate } from "./logic";

interface Props {
  folder: Folder;
  all: Folder[];
  tasks: Task[];
  today: Date;
  onOpenTask: (id: string) => void;
  onDone: (id: string) => void;
  onAdd: (folderId: string) => void;
}

export function FolderPanel({ folder, all, tasks, today, onOpenTask, onDone, onAdd }: Props) {
  const p = folderProgress(folder, all, tasks, today);
  const subIds = new Set([folder.id, ...all.filter((f) => f.parent_id === folder.id).map((f) => f.id)]);
  const next = tasks
    .filter((t) => t.folder_id && subIds.has(t.folder_id) && t.state !== "done" && !tasks.some((c) => c.parent_id === t.id && c.state !== "done"))
    .sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"))
    .slice(0, 3);
  const status = p.pct === null
    ? "아직 할 일이 없어요"
    : p.gap === null
      ? `${p.done} / ${p.total} 끝냄`
      : isBehind(p)
        ? `계획 ${p.expected}%보다 ${p.gap}% 늦어요`
        : p.gap < -5
          ? `계획보다 ${-p.gap}% 앞서요`
          : "계획대로 가고 있어요";
  const now = Math.min(92, Math.max(8, p.expected ?? 0));

  return (
    <section className="panel accent" aria-label={`${folder.name} 자세히`}>
      <div className="panel-head">
        <div>
          <div className="eyebrow">지금 보는 폴더</div>
          <h2>{folder.name}</h2>
          {folder.goal && <p className="goal">{folder.goal}</p>}
        </div>
        <div className="panel-num">
          <div className="num big">{p.pct ?? "–"}<small>%</small></div>
          <div className="status">{status}</div>
        </div>
      </div>
      {folder.start_date && folder.end_date && (
        <div className="timeline">
          <div className="tl-ends"><span>시작 {shortDate(folder.start_date)}</span><span>마감 {shortDate(folder.end_date)}</span></div>
          <div className="tl-track">
            <div className="tl-rail" />
            <div className="tl-fill" style={{ width: `${p.pct ?? 0}%` }} />
            {p.expected !== null && <span className="tl-plan" style={{ left: `${p.expected}%` }} />}
            <span className="tl-now" style={{ left: `${now}%` }}>지금 여기</span>
          </div>
          <div className="tl-legend">흰 막대는 한 만큼, 세로 선은 지금쯤 계획</div>
        </div>
      )}
      <div className="next">
        <div className="eyebrow">다음 할 일</div>
        {next.length === 0 && <p className="empty-inline">남은 할 일이 없어요.</p>}
        {next.map((t) => (
          <div className="next-row" key={t.id}>
            <button className="check light" aria-label={`완료: ${t.title}`} onClick={() => onDone(t.id)} />
            <button className="link-row" onClick={() => onOpenTask(t.id)}>{t.title}</button>
            <span className="meta">{dueLabel(t.due, today)}</span>
          </div>
        ))}
      </div>
      <button className="btn dark" onClick={() => onAdd(folder.id)}>이 폴더에 할 일 더하기</button>
    </section>
  );
}
