export type Size = "xs" | "s" | "m" | "l" | "xl";
export type TaskState = "todo" | "doing" | "blocked" | "done";

export interface Area {
  id: string;
  name: string;
  sort: number;
}

export interface Folder {
  id: string;
  area_id: string | null;
  parent_id: string | null;
  name: string;
  goal: string | null;
  start_date: string | null;
  end_date: string | null;
  status: "active" | "paused" | "done" | "archived";
  sort: number;
}

export interface ChecklistItem {
  text: string;
  done: boolean;
}

export interface Task {
  id: string;
  folder_id: string | null;
  parent_id: string | null;
  title: string;
  due: string | null;
  done_at: string | null;
  size: Size | null;
  urgency: number | null;
  state: TaskState;
  blocked_note: string | null;
  checklist: ChecklistItem[];
  notes: string | null;
  result_url: string | null;
  created_at: string;
}

export interface Habit {
  id: string;
  name: string;
  per_week: number;
  sort: number;
  active: boolean;
}

export interface HabitLog {
  habit_id: string;
  day: string;
}

export interface Review {
  id: string;
  kind: "day" | "week" | "month" | "quarter" | "year";
  period_start: string;
  body: string | null;
  tier: string | null;
}

export type Energy = "high" | "mid" | "low";
