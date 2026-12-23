import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";
import { addDays, dayKey } from "./logic";
import type { Area, Folder, Habit, HabitLog, Review, Task, TaskState } from "./types";

export interface Data {
  areas: Area[];
  folders: Folder[];
  tasks: Task[];
  habits: Habit[];
  logs: HabitLog[];
  reviews: Review[];
}

const EMPTY: Data = { areas: [], folders: [], tasks: [], habits: [], logs: [], reviews: [] };

export function useData(enabled: boolean) {
  const [data, setData] = useState<Data>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    const since = dayKey(addDays(new Date(), -400));
    const [a, f, t, h, l, r] = await Promise.all([
      supabase.from("areas").select("id,name,sort").order("sort"),
      supabase.from("folders").select("id,area_id,parent_id,name,goal,start_date,end_date,status,sort").order("end_date", { nullsFirst: false }),
      supabase.from("tasks").select("id,folder_id,parent_id,title,due,done_at,size,urgency,state,blocked_note,checklist,notes,result_url,created_at"),
      supabase.from("habits").select("id,name,per_week,sort,active").order("sort"),
      supabase.from("habit_logs").select("habit_id,day").gte("day", since),
      supabase.from("reviews").select("id,kind,period_start,body,tier").order("period_start", { ascending: false }).limit(60),
    ]);
    const err = [a, f, t, h, l, r].find((x) => x.error)?.error;
    if (err) setError("데이터를 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.");
    else setError(null);
    setData({
      areas: (a.data ?? []) as Area[],
      folders: (f.data ?? []) as Folder[],
      tasks: (t.data ?? []) as Task[],
      habits: (h.data ?? []) as Habit[],
      logs: (l.data ?? []) as HabitLog[],
      reviews: (r.data ?? []) as Review[],
    });
    setLoading(false);
  }, [enabled]);

  useEffect(() => {
    void load();
  }, [load]);

  // Optimistic local change, then write; reload on failure so the screen never lies.
  const patchTask = useCallback(async (id: string, patch: Partial<Task>) => {
    setData((d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
    const { data: row, error: e } = await supabase.from("tasks").update(patch).eq("id", id).select().single();
    if (e) {
      setError("저장하지 못했어요. 다시 시도해 주세요.");
      void load();
    } else if (row) {
      setData((d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === id ? (row as Task) : t)) }));
    }
  }, [load]);

  const setState = useCallback((id: string, state: TaskState) => {
    const patch: Partial<Task> = state === "done" ? { state, done_at: new Date().toISOString() } : { state, done_at: null };
    return patchTask(id, patch);
  }, [patchTask]);

  const addTask = useCallback(async (t: Partial<Task> & { title: string }) => {
    const { data: row, error: e } = await supabase.from("tasks").insert(t).select().single();
    if (e) setError("할 일을 더하지 못했어요.");
    else setData((d) => ({ ...d, tasks: [...d.tasks, row as Task] }));
  }, []);

  const toggleHabit = useCallback(async (habitId: string, day: string) => {
    const has = data.logs.some((l) => l.habit_id === habitId && l.day === day);
    setData((d) => ({ ...d, logs: has ? d.logs.filter((l) => !(l.habit_id === habitId && l.day === day)) : [...d.logs, { habit_id: habitId, day }] }));
    const q = has
      ? supabase.from("habit_logs").delete().eq("habit_id", habitId).eq("day", day)
      : supabase.from("habit_logs").insert({ habit_id: habitId, day });
    const { error: e } = await q;
    if (e) {
      setError("습관 기록을 저장하지 못했어요.");
      void load();
    }
  }, [data.logs, load]);

  const saveReview = useCallback(async (kind: Review["kind"], period_start: string, body: string) => {
    const { data: row, error: e } = await supabase.from("reviews").upsert({ kind, period_start, body }, { onConflict: "owner,kind,period_start" }).select().single();
    if (e) setError("회고를 저장하지 못했어요.");
    else setData((d) => ({ ...d, reviews: [row as Review, ...d.reviews.filter((x) => x.id !== (row as Review).id)] }));
  }, []);

  return { data, loading, error, setError, reload: load, patchTask, setState, addTask, toggleHabit, saveReview };
}

export type Store = ReturnType<typeof useData>;
