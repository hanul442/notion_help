// 화면에서 고친 내용을 서버 답을 기다리지 않고 먼저 보여 주기 위한 계산이에요.
// Worker의 taskPatchCols 와 같은 규칙을 따라요.
import type { Size, State, Task } from "./types";

export interface TaskPatch {
  name?: string;
  state?: State;
  done?: boolean;
  now?: boolean;
  deadline?: string | null;
  size?: Size | null;
  folderId?: string | null;
}

export function applyTaskPatch(old: Task, p: TaskPatch, today: string): Task {
  const t: Task = { ...old };
  let state: State | undefined;
  if (typeof p.done === "boolean") state = p.done ? "완료" : old.state === "완료" || old.completedAt ? "할 일" : old.state ?? "할 일";
  if (p.state) state = p.state;
  if (state) {
    t.state = state;
    if (state === "완료" && !old.completedAt) t.completedAt = today;
    if (state !== "완료") t.completedAt = null;
    if (state === "완료" || state === "취소") t.now = false;
  }
  if (typeof p.now === "boolean" && !(state === "완료" || state === "취소")) t.now = p.now;
  if (p.deadline !== undefined) {
    if (!old.firstDeadline && (old.deadline || p.deadline)) t.firstDeadline = old.deadline ?? p.deadline ?? null;
    t.deadline = p.deadline;
  }
  if (p.size !== undefined) t.size = p.size;
  if (p.folderId !== undefined) t.folderId = p.folderId;
  if (typeof p.name === "string" && p.name.trim()) t.name = p.name.trim();
  return t;
}
