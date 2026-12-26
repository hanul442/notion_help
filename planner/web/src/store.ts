import { useCallback, useEffect, useRef, useState } from "react";
import type { CaptureItem, HabitKey, Memo, Snapshot, Task } from "../../shared/types";
import { applyTaskPatch, type TaskPatch } from "../../shared/patch";
import { localDay } from "../../shared/dates";
import { store as ls } from "./storage";

const LOCAL_KEY = "hangeoreum:snapshot";

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    credentials: "same-origin",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {}
  if (!res.ok) throw new Error(data?.error ?? (res.status === 403 ? "다시 로그인해 주세요." : "잠깐 문제가 생겼어요."));
  return data as T;
}

function loadLocal(): Snapshot | null {
  try {
    const s = JSON.parse(ls.get(LOCAL_KEY) ?? "null");
    return s?.version === 3 ? s : null;
  } catch {
    return null;
  }
}

/**
 * 화면 데이터 한 곳.
 * - 열자마자 폰에 저장해 둔 지난 묶음을 먼저 보여 주고, 뒤에서 새 묶음을 받아요.
 * - 체크는 화면에 먼저 반영하고 노션에 써요. 실패하면 다시 받아서 화면이 틀린 채로 남지 않게 해요.
 */
export function useStore() {
  const [snap, setSnapState] = useState<Snapshot | null>(() => loadLocal());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const snapRef = useRef(snap);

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

  useEffect(() => {
    void load();
    const onShow = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [load]);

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
      await call("PATCH", "/api/review/today", { habits: { [key]: value } });
    } catch (e) {
      fail(e);
    }
  }, [setSnap, fail]);

  const saveReview = useCallback(async (fields: { keep?: string; problem?: string; try?: string }) => {
    const today = localDay(new Date());
    setSnap((s) => ({ ...s, days: s.days.map((d) => (d.date === today ? { ...d, ...fields } : d)) }));
    try {
      await call("PATCH", "/api/review/today", fields);
    } catch (e) {
      fail(e);
    }
  }, [setSnap, fail]);

  const classify = useCallback(async (text: string) => call<{ items: CaptureItem[]; ai: "used" | "skipped" | "failed" }>("POST", "/api/capture/classify", { text }), []);

  const commit = useCallback(async (items: { text: string; kind: "task" | "memo"; folderId: string | null }[]) => {
    const r = await call<{ tasks: Task[]; memos: Memo[]; failed: number; failedIdx?: number[] }>("POST", "/api/capture/commit", { items });
    setSnap((s) => ({ ...s, tasks: [...s.tasks, ...r.tasks], memos: [...r.memos, ...s.memos] }));
    return r;
  }, [setSnap]);

  const memoDone = useCallback(async (id: string) => {
    setSnap((s) => ({ ...s, memos: s.memos.filter((m) => m.id !== id) }));
    try {
      await call("PATCH", `/api/memos/${id}`, { done: true });
    } catch (e) {
      fail(e);
    }
  }, [setSnap, fail]);

  return { snap, loading, error, setError, reload: load, patchTask, addTask, toggleHabit, saveReview, classify, commit, memoDone };
}

export type Store = ReturnType<typeof useStore>;
