import { useEffect, useRef, useState } from "react";
import type { ChecklistItem, Folder, Size, Task, TaskState } from "./types";
import { SIZE_LABEL } from "./logic";

interface Props {
  task: Task | null;
  /** Folder to put a new task in, when task is null. */
  folderId: string | null;
  folders: Folder[];
  onClose: () => void;
  onSave: (patch: Partial<Task> & { title: string }) => void;
}

const STATES: { key: TaskState; label: string }[] = [
  { key: "todo", label: "할 일" },
  { key: "doing", label: "진행 중" },
  { key: "blocked", label: "막힘" },
  { key: "done", label: "끝냄" },
];

/** Slide-over: details open beside the page instead of a new page. */
export function TaskSheet({ task, folderId, folders, onClose, onSave }: Props) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [folder, setFolder] = useState(task?.folder_id ?? folderId ?? "");
  const [due, setDue] = useState(task?.due ?? "");
  const [size, setSize] = useState<Size | "">(task?.size ?? "");
  const [state, setState] = useState<TaskState>(task?.state ?? "todo");
  const [note, setNote] = useState(task?.blocked_note ?? "");
  const [notes, setNotes] = useState(task?.notes ?? "");
  const [url, setUrl] = useState(task?.result_url ?? "");
  const [items, setItems] = useState<ChecklistItem[]>(task?.checklist ?? []);
  const [newItem, setNewItem] = useState("");
  const first = useRef<HTMLInputElement>(null);

  useEffect(() => {
    first.current?.focus();
    const onEsc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [onClose]);

  function save(e?: React.FormEvent) {
    e?.preventDefault();
    if (!title.trim()) return;
    const patch: Partial<Task> & { title: string } = {
      title: title.trim(),
      folder_id: folder || null,
      due: due || null,
      size: (size || null) as Size | null,
      state,
      blocked_note: state === "blocked" ? note || null : null,
      notes: notes || null,
      result_url: url || null,
      checklist: items,
    };
    if (state === "done" && task?.state !== "done") patch.done_at = new Date().toISOString();
    if (state !== "done") patch.done_at = null;
    onSave(patch);
  }

  const sorted = [...folders].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="sheet-wrap" role="presentation" onClick={onClose}>
      <form className="sheet glass" role="dialog" aria-modal="true" aria-label={task ? "할 일 자세히" : "새 할 일"} onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <div className="row-between">
          <span className="eyebrow">{task ? "할 일 자세히" : "새 할 일"}</span>
          <button type="button" className="icon-btn" aria-label="닫기" onClick={onClose}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <label className="field">
          <span>이름</span>
          <input ref={first} value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="무엇을 할까요" />
        </label>
        <div className="seg" role="radiogroup" aria-label="상태">
          {STATES.map((s) => (
            <button type="button" key={s.key} role="radio" aria-checked={state === s.key} className={state === s.key ? "on" : ""} onClick={() => setState(s.key)}>{s.label}</button>
          ))}
        </div>
        {state === "blocked" && (
          <label className="field">
            <span>막힌 이유</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="무엇을 기다리는 중인가요" />
          </label>
        )}
        <div className="grid2">
          <label className="field">
            <span>폴더</span>
            <select value={folder} onChange={(e) => setFolder(e.target.value)}>
              <option value="">폴더 없음</option>
              {sorted.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>마감</span>
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
        </div>
        <div className="field">
          <span>크기</span>
          <div className="seg small" role="radiogroup" aria-label="크기">
            {(Object.keys(SIZE_LABEL) as Size[]).map((s) => (
              <button type="button" key={s} role="radio" aria-checked={size === s} className={size === s ? "on" : ""} onClick={() => setSize(size === s ? "" : s)} title={SIZE_LABEL[s]}>{s.toUpperCase()}</button>
            ))}
          </div>
        </div>
        <div className="field">
          <span>체크리스트</span>
          {items.map((it, i) => (
            <div className="check-row" key={i}>
              <button type="button" className={`check ${it.done ? "on" : ""}`} aria-label={`${it.done ? "완료 취소" : "완료"}: ${it.text}`} onClick={() => setItems(items.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))}>{it.done ? "✓" : ""}</button>
              <span className={it.done ? "struck" : ""}>{it.text}</span>
              <button type="button" className="icon-btn sm" aria-label={`지우기: ${it.text}`} onClick={() => setItems(items.filter((_, j) => j !== i))}>×</button>
            </div>
          ))}
          <div className="check-add">
            <input value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder="단계 더하기"
              onKeyDown={(e) => { if (e.key === "Enter" && newItem.trim()) { e.preventDefault(); setItems([...items, { text: newItem.trim(), done: false }]); setNewItem(""); } }} />
          </div>
        </div>
        <label className="field">
          <span>메모</span>
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        <label className="field">
          <span>결과물 링크</span>
          <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
        </label>
        <button className="btn primary">{task ? "저장" : "더하기"}</button>
      </form>
    </div>
  );
}
