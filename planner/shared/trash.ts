// 지우기·휴지통 규칙. Worker(D1)와 미리보기가 같이 써요 (2026-12-29 한서님이 휴지통으로 정함).
import { addDays } from "./dates";
import type { Folder, Task } from "./types";

/** 휴지통에 두는 날 수. 지난 건 다음에 열 때 영영 지워요. */
export const TRASH_DAYS = 30;

export type TrashKind = "task" | "folder";
/** 휴지통 한 줄 (화면용, 지운 내용 자체는 Worker에만 있어요) */
export interface TrashItem {
  id: string;
  kind: TrashKind;
  name: string;
  deletedAt: string; // YYYY-MM-DD
  tasks: number; // 같이 지운 할 일 수
  folders: number; // 같이 지운 하위 폴더까지 센 폴더 수
}

/** 지운 날이 이 날보다 앞이면 영영 지워요. */
export const trashCutoff = (today: string) => addDays(today, -TRASH_DAYS);
/** 휴지통에서 며칠 남았는지 */
export const daysLeft = (deletedAt: string, today: string) => Math.max(0, TRASH_DAYS - Math.round((Date.parse(today) - Date.parse(deletedAt)) / 86400000));

type F = Pick<Folder, "id" | "parentId">;
type T = Pick<Task, "id" | "folderId" | "parentId">;

/** 어떤 줄들을 지우고(휴지통으로), 어떤 할 일을 보관함으로 옮길지 정해요.
 * - 할 일: 그 할 일과 그 아래 하위 할 일
 * - 폴더: 그 폴더와 하위 폴더 전부. 안의 할 일은 keepTasks 면 보관함으로, 아니면 같이 휴지통으로 */
export function trashPlan(folders: F[], tasks: T[], kind: TrashKind, id: string, keepTasks = false): { folderIds: string[]; taskIds: string[]; moveIds: string[] } {
  const subTasks = (roots: Set<string>) => {
    let grew = true;
    while (grew) {
      grew = false;
      for (const t of tasks) if (t.parentId && roots.has(t.parentId) && !roots.has(t.id)) roots.add(t.id), (grew = true);
    }
    return roots;
  };
  if (kind === "task") return { folderIds: [], taskIds: [...subTasks(new Set(tasks.some((t) => t.id === id) ? [id] : []))], moveIds: [] };
  const fs = new Set(folders.some((f) => f.id === id) ? [id] : []);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of folders) if (f.parentId && fs.has(f.parentId) && !fs.has(f.id)) fs.add(f.id), (grew = true);
  }
  const inside = new Set(tasks.filter((t) => t.folderId && fs.has(t.folderId)).map((t) => t.id));
  if (keepTasks) return { folderIds: [...fs], taskIds: [], moveIds: [...inside] };
  return { folderIds: [...fs], taskIds: [...subTasks(inside)], moveIds: [] };
}

/** 폴더에서 보관함으로 옮기는 할 일: 폴더를 비우고, 안 끝낸 건 보관함 상태로. 분야는 남겨서 티어 점수가 안 빠지게 해요. */
export function movedOut<X extends Pick<Task, "folderId" | "state" | "completedAt" | "areaId">>(t: X, folderArea: string | null): X {
  const open = !t.completedAt && t.state !== "완료" && t.state !== "취소";
  return { ...t, folderId: null, state: open ? "보관함" : t.state, areaId: t.areaId ?? folderArea };
}
