import { useCallback, useEffect, useRef, useState } from "react";
import type { CaptureItem, Energy, Folder, FocusSession, HabitKey, Memo, PeriodReview, Snapshot, Task } from "../../shared/types";
import { mergeResults, ruleClassify, splitLines } from "../../shared/classify";
import { applyTaskPatch, type TaskPatch } from "../../shared/patch";
import { localDay } from "../../shared/dates";
import { store as ls } from "./storage";
import { movedOut, trashPlan, type TrashItem, type TrashKind } from "../../shared/trash";

const LOCAL_KEY = "hangeoreum:snapshot";
const OUTBOX_KEY = "hangeoreum:outbox";

/** 신호가 없어서 서버에 닿지 못했을 때 */
export class OfflineError extends Error {
  constructor() {
    super("지금 인터넷이 안 돼요.");
  }
}

type CommitItem = { text: string; kind: "task" | "memo"; folderId: string | null };
type CommitResult = { tasks: Task[]; memos: Memo[]; failed: number; failedIdx?: number[]; queued?: number };

function readOutbox(): CommitItem[] {
  try {
    const v = JSON.parse(ls.get(OUTBOX_KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
const writeOutbox = (items: CommitItem[]) => (items.length ? ls.set(OUTBOX_KEY, JSON.stringify(items)) : ls.remove(OUTBOX_KEY));

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: "same-origin",
      headers: body === undefined ? {} : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new OfflineError();
  }
  let data: any = null;
  try {
    data = await res.json();
  } catch {}
  if (!res.ok) throw Object.assign(new Error(data?.error ?? (res.status === 403 ? "다시 로그인해 주세요." : "잠깐 문제가 생겼어요.")), { status: res.status });
  return data as T;
}

function loadLocal(): Snapshot | null {
  try {
    const s = JSON.parse(ls.get(LOCAL_KEY) ?? "null");
    return s?.version === 4 ? s : null;
  } catch {
    return null;
  }
}

/**
 * 화면 데이터 한 곳.
 * - 열자마자 폰에 저장해 둔 지난 묶음을 먼저 보여 주고, 뒤에서 새 묶음을 받아요.
 * - 체크는 화면에 먼저 반영하고 서버(D1)에 써요. 실패하면 다시 받아서 화면이 틀린 채로 남지 않게 해요.
 */
export function useStore() {
  const [snap, setSnapState] = useState<Snapshot | null>(() => loadLocal());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const snapRef = useRef(snap);
  const [outbox, setOutbox] = useState<CommitItem[]>(() => readOutbox());
  const flushing = useRef(false);
  /** 방금 지운 것 (화면 아래 "되돌리기"용) */
  const [undo, setUndo] = useState<TrashItem | null>(null);

  const setSnap = useCallback((next: Snapshot | ((s: Snapshot) => Snapshot)) => {
    setSnapState((prev) => {
      const v = typeof next === "function" ? (prev ? next(prev) : prev) : next;
      snapRef.current = v;
      if (v) ls.set(LOCAL_KEY, JSON.stringify(v));
      return v;
    });
  }, []);

  const load = useCallback(async (force = false) => {
    setLoading(true);
    try {
      const s = await call<Snapshot>(force ? "POST" : "GET", force ? "/api/refresh" : "/api/snapshot");
      setSnap(s);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [setSnap]);

  /** 폰에 남겨 둔 수집 줄을 보내요. 못 보낸 줄은 그대로 남겨요. */
  const flush = useCallback(async () => {
    const items = readOutbox();
    if (!items.length || flushing.current) return;
    flushing.current = true;
    try {
      for (let i = 0; i < items.length; i += 50) {
        const chunk = items.slice(i, i + 50);
        const r = await call<CommitResult>("POST", "/api/capture/commit", { items: chunk });
        setSnap((s) => ({ ...s, tasks: [...s.tasks, ...r.tasks], memos: [...r.memos, ...s.memos] }));
        const keep = new Set(r.failedIdx ?? []);
        const rest = [...chunk.filter((_, j) => keep.has(j)), ...items.slice(i + 50)];
        writeOutbox(rest);
        setOutbox(rest);
        if (keep.size) break;
      }
    } catch {
      // 아직 연결이 안 되면 다음에 다시 보내요.
    } finally {
      flushing.current = false;
    }
  }, [setSnap]);

  useEffect(() => {
    void load().then(flush);
    const onShow = () => document.visibilityState === "visible" && void load().then(flush);
    const onOnline = () => void flush();
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("online", onOnline);
    };
  }, [load, flush]);

  const fail = useCallback((e: unknown) => {
    setError((e as Error).message);
    void load();
  }, [load]);

  const patchTask = useCallback(async (id: string, patch: TaskPatch) => {
    const today = localDay(new Date());
    setSnap((s) => ({ ...s, tasks: s.tasks.map((t) => (t.id === id ? applyTaskPatch(t, patch, today) : t)) }));
    try {
      const { task } = await call<{ task: Task }>("PATCH", `/api/tasks/${id}`, patch);
      setSnap((s) => ({ ...s, tasks: s.tasks.map((t) => (t.id === id ? task : t)) }));
    } catch (e) {
      fail(e);
    }
  }, [setSnap, fail]);

  const addTask = useCallback(async (t: { name: string; folderId?: string | null; deadline?: string | null; now?: boolean }) => {
    try {
      const { task } = await call<{ task: Task }>("POST", "/api/tasks", t);
      setSnap((s) => ({ ...s, tasks: [...s.tasks, task] }));
    } catch (e) {
      fail(e);
    }
  }, [setSnap, fail]);

  const toggleHabit = useCallback(async (key: HabitKey, value: boolean) => {
    const today = localDay(new Date());
    setSnap((s) => ({ ...s, days: s.days.map((d) => (d.date === today ? { ...d, habits: { ...d.habits, [key]: value } } : d)) }));
    try {
      const { review, tasks } = await call<{ review: Snapshot["days"][number]; tasks?: Task[] }>("PATCH", "/api/review/today", { habits: { [key]: value } });
      setSnap((s) => {
        // 습관 폴더 할 일(티어 점수용)은 서버가 돌려준 오늘 것으로 바꿔요.
        const habitFolders = new Set(s.folders.filter((f) => f.habits).map((f) => f.id));
        const keep = s.tasks.filter((t) => !(t.folderId && habitFolders.has(t.folderId) && t.completedAt === review.date));
        return {
          ...s,
          days: s.days.some((d) => d.id === review.id) ? s.days.map((d) => (d.id === review.id ? review : d)) : [...s.days, review],
          tasks: tasks ? [...keep, ...tasks] : s.tasks,
        };
      });
    } catch (e) {
      fail(e);
    }
  }, [setSnap, fail]);

  const saveReview = useCallback(async (fields: { keep?: string; problem?: string; try?: string; energy?: Energy | null }) => {
    const today = localDay(new Date());
    setSnap((s) => ({ ...s, days: s.days.map((d) => (d.date === today ? { ...d, ...fields } : d)) }));
    try {
      const { review } = await call<{ review: Snapshot["days"][number] }>("PATCH", "/api/review/today", fields);
      setSnap((s) => ({ ...s, days: s.days.some((d) => d.id === review.id) ? s.days.map((d) => (d.id === review.id ? review : d)) : [...s.days, review] }));
    } catch (e) {
      fail(e);
    }
  }, [setSnap, fail]);

  const classify = useCallback(async (text: string): Promise<{ items: CaptureItem[]; ai: "used" | "skipped" | "failed" | "offline" }> => {
    try {
      return await call("POST", "/api/capture/classify", { text });
    } catch (e) {
      if (!(e instanceof OfflineError)) throw e;
      // 신호가 없으면 폰에서 규칙으로만 나눠요.
      const folders = snapRef.current?.folders ?? [];
      return { items: mergeResults(splitLines(text).map((l) => ruleClassify(l, folders)), null), ai: "offline" };
    }
  }, []);

  const commit = useCallback(async (items: CommitItem[]): Promise<CommitResult> => {
    try {
      const r = await call<CommitResult>("POST", "/api/capture/commit", { items });
      setSnap((s) => ({ ...s, tasks: [...s.tasks, ...r.tasks], memos: [...r.memos, ...s.memos] }));
      return r;
    } catch (e) {
      if (!(e instanceof OfflineError)) throw e;
      const next = [...readOutbox(), ...items];
      writeOutbox(next);
      setOutbox(next);
      return { tasks: [], memos: [], failed: 0, queued: items.length };
    }
  }, [setSnap]);

  const savePeriod = useCallback(async (id: string, fields: Partial<Pick<PeriodReview, "keep" | "problem" | "try" | "highlight" | "score" | "done">>) => {
    setSnap((s) => ({ ...s, periods: s.periods.map((p) => (p.id === id ? { ...p, ...fields } : p)) }));
    try {
      const { review } = await call<{ review: PeriodReview }>("PATCH", `/api/reviews/${id}`, fields);
      setSnap((s) => ({ ...s, periods: s.periods.map((p) => (p.id === id ? review : p)) }));
    } catch (e) {
      fail(e);
    }
  }, [setSnap, fail]);

  const memoDone = useCallback(async (id: string) => {
    setSnap((s) => ({ ...s, memos: s.memos.filter((m) => m.id !== id) }));
    try {
      await call("PATCH", `/api/memos/${id}`, { done: true });
    } catch (e) {
      fail(e);
    }
  }, [setSnap, fail]);

  /** 폴더 만들기(id 없음)·고치기. 성공하면 만든·고친 폴더를 돌려줘요. */
  const saveFolder = useCallback(async (id: string | null, fields: Partial<Omit<Folder, "id">>): Promise<Folder | null> => {
    try {
      const { folder } = id ? await call<{ folder: Folder }>("PATCH", `/api/folders/${id}`, fields) : await call<{ folder: Folder }>("POST", "/api/folders", fields);
      setSnap((s) => ({ ...s, folders: s.folders.some((f) => f.id === folder.id) ? s.folders.map((f) => (f.id === folder.id ? folder : f)) : [...s.folders, folder] }));
      return folder;
    } catch (e) {
      fail(e);
      return null;
    }
  }, [setSnap, fail]);

  /** 집중 타이머 기록. 실패하면 알려 주고 false. */
  const addFocus = useCallback(async (taskId: string | null, minutes: number): Promise<boolean> => {
    try {
      const { focus } = await call<{ focus: FocusSession }>("POST", "/api/focus", { taskId, minutes });
      setSnap((s) => ({ ...s, focus: [...(s.focus ?? []), focus] }));
      return true;
    } catch (e) {
      fail(e);
      return false;
    }
  }, [setSnap, fail]);

  /** AI 구슬에 묻기. 답 글이나 오류 글을 돌려줘요 (화면 오류 알림은 안 띄워요). */
  const askAi = useCallback(async (mode: "today" | "week" | "split" | "free", question = ""): Promise<{ ok: true; answer: string } | { ok: false; error: string }> => {
    try {
      const { answer } = await call<{ answer: string }>("POST", "/api/ai/ask", { mode, question });
      return { ok: true, answer };
    } catch (e: any) {
      return { ok: false, error: e?.message ?? "AI가 답을 못 했어요." };
    }
  }, []);

  /** 할 일·폴더를 휴지통으로. 폴더는 keepTasks 면 안의 할 일을 보관함으로 옮겨요. 화면에서 먼저 빼고 서버에 써요. */
  const trash = useCallback(async (kind: TrashKind, id: string, keepTasks = false): Promise<boolean> => {
    const s0 = snapRef.current;
    if (!s0) return false;
    const plan = trashPlan(s0.folders, s0.tasks, kind, id, keepTasks);
    const gone = new Set([...plan.folderIds, ...plan.taskIds]);
    const move = new Set(plan.moveIds);
    const areaOf = (fid: string | null) => {
      let f = s0.folders.find((x) => x.id === fid);
      for (let i = 0; f && i < 20; i++) {
        if (f.areaId) return f.areaId;
        f = s0.folders.find((x) => x.id === f!.parentId);
      }
      return null;
    };
    setSnap((s) => ({
      ...s,
      folders: s.folders.filter((f) => !gone.has(f.id)),
      tasks: s.tasks.filter((t) => !gone.has(t.id)).map((t) => (move.has(t.id) ? movedOut(t, areaOf(t.folderId)) : t)),
      memos: s.memos.map((m) => (m.folderId && gone.has(m.folderId) ? { ...m, folderId: null } : m)),
    }));
    try {
      const { item } = await call<{ item: TrashItem }>("POST", "/api/trash", { kind, id, keepTasks });
      setSnap((s) => ({ ...s, trash: [item, ...(s.trash ?? [])] }));
      setUndo(item);
      return true;
    } catch (e) {
      fail(e);
      return false;
    }
  }, [setSnap, fail]);

  /** 휴지통에서 되살려요. 여러 표가 같이 바뀌어서 다시 받아요. */
  const restore = useCallback(async (id: string) => {
    setUndo((u) => (u?.id === id ? null : u));
    setSnap((s) => ({ ...s, trash: (s.trash ?? []).filter((t) => t.id !== id) }));
    try {
      await call("POST", `/api/trash/${id}/restore`, {});
      await load();
    } catch (e) {
      fail(e);
    }
  }, [setSnap, fail, load]);

  /** 휴지통에서 영영 지우기 (id 없으면 휴지통 비우기) */
  const purge = useCallback(async (id: string | null) => {
    setSnap((s) => ({ ...s, trash: id ? (s.trash ?? []).filter((t) => t.id !== id) : [] }));
    try {
      await call("POST", id ? `/api/trash/${id}/purge` : "/api/trash/empty", {});
    } catch (e) {
      fail(e);
    }
  }, [setSnap, fail]);

  /** 백업이나 노션에서 옮긴 파일 넣기. 이미 데이터가 있으면 409 로 와요. */
  const importData = useCallback(async (data: unknown, replace: boolean): Promise<{ ok: true; counts: Record<string, number> } | { ok: false; conflict: boolean; error: string }> => {
    try {
      const r = await call<{ counts: Record<string, number> }>("POST", "/api/import", { ...(data as object), replace });
      await load(true);
      return { ok: true, counts: r.counts };
    } catch (e: any) {
      return { ok: false, conflict: e?.status === 409, error: e?.message ?? "넣지 못했어요." };
    }
  }, [load]);

  return { snap, loading, error, setError, reload: load, patchTask, addTask, toggleHabit, saveReview, classify, commit, memoDone, savePeriod, saveFolder, importData, addFocus, askAi, outbox: outbox.length, flush, trash, restore, purge, undo, clearUndo: () => setUndo(null) };
}

export type Store = ReturnType<typeof useStore>;
