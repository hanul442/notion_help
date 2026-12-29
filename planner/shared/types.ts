// 화면과 Worker가 같이 쓰는 데이터 모양이에요.

export type Size = "xs" | "s" | "m" | "l" | "xl";
/** 노션 ꜱᴛᴀᴛᴇ 칸에 고르는 값. 기한초과·연기·늦은 완료는 고르지 않고 계산해요. */
export type State = "보관함" | "할 일" | "진행 중" | "막힘" | "완료" | "취소";
export const STATES: State[] = ["보관함", "할 일", "진행 중", "막힘", "완료", "취소"];

export const HABIT_KEYS = ["water", "read", "longform", "english", "workout"] as const;
export type HabitKey = (typeof HABIT_KEYS)[number];
export const HABIT_LABEL: Record<HabitKey, string> = {
  water: "물",
  read: "독서",
  longform: "롱폼",
  english: "영어",
  workout: "운동",
};

/** 웹에서 보여 주는 크기 이름 (노션 값은 xꜱ~xʟ 그대로) */
export const SIZE_LABEL: Record<Size, string> = { xs: "S1", s: "S2", m: "S3", l: "S5", xl: "S8" };
export const SIZE_ORDER: Size[] = ["xs", "s", "m", "l", "xl"];

/** 그날 고른 에너지 (노션 매일 회고 ᴇɴᴇʀɢʏ) */
export type Energy = "풀" | "보통" | "저전력";
export const ENERGIES: Energy[] = ["풀", "보통", "저전력"];
/** 저전력 날에도 하는 최소 습관. 나머지는 그날 "쉼"이라 연속 기록이 끊기지 않아요. */
export const MIN_HABITS: HabitKey[] = ["water", "english"];

export interface Area {
  id: string;
  name: string;
}
export interface Folder {
  id: string;
  name: string;
  goal: string;
  areaId: string | null;
  parentId: string | null;
  start: string | null;
  end: string | null;
  habits: boolean;
}
export interface Task {
  id: string;
  name: string;
  createdAt: string; // YYYY-MM-DD
  state: State | null; // 노션 ꜱᴛᴀᴛᴇ 원래 값 (비어 있을 수 있음)
  now: boolean;
  deadline: string | null;
  firstDeadline: string | null;
  completedAt: string | null;
  size: Size | null;
  folderId: string | null;
  areaId: string | null;
  parentId: string | null;
}
export interface Memo {
  id: string;
  name: string;
  type: string | null;
  createdAt: string;
  folderId: string | null;
}
export interface DayReview {
  id: string;
  date: string;
  keep: string;
  problem: string;
  try: string;
  habits: Record<HabitKey, boolean>;
  energy: Energy | null;
}
export type PeriodKind = "week" | "month" | "quarter" | "year";
/** 주·달·분기·년 회고 (페이지는 review-sync 가 만들어요) */
export interface PeriodReview {
  id: string;
  kind: PeriodKind;
  name: string;
  start: string;
  end: string;
  keep: string;
  problem: string;
  try: string;
  highlight: string;
  score: number | null; // 만족도 1~10
  done: boolean;
  tier: string; // review-sync 가 23:50에 적는 티어 기록
}
/** 업로드 끝낸 콘텐츠 (티어 점수용) */
/** 집중 타이머 한 번 (끝까지 했거나 중간에 멈춘 만큼) */
export interface FocusSession {
  id: string;
  taskId: string | null;
  date: string;
  minutes: number;
}

export interface Upload {
  id: string;
  date: string;
  areaIds: string[];
}
/** 하루 한 번 KV에 쌓는 상태별 개수 */
export interface StatPoint {
  date: string;
  inbox: number;
  todo: number;
  doing: number;
  blocked: number;
  overdue: number;
  done: number; // 그날까지 끝낸 누적
  scores?: Record<string, number>; // 분야 id → 그날 시즌 점수
}
export interface Snapshot {
  version: 4;
  builtAt: string;
  today: string;
  areas: Area[];
  folders: Folder[];
  tasks: Task[];
  memos: Memo[];
  uploads: Upload[]; // 지난 시즌 시작부터 업로드 끝낸 콘텐츠
  periods: PeriodReview[]; // 최근 1년 주·달·분기·년 회고 (시작일 오름차순)
  days: DayReview[]; // 최근 1년 매일 회고 (날짜 오름차순)
  history: StatPoint[];
  focus?: FocusSession[]; // 최근 1년 집중 기록 (예전 기기 저장본엔 없을 수 있어요)
  trash?: import("./trash").TrashItem[]; // 휴지통 (최근 지운 것부터, 30일 지나면 사라져요)
}

/** 붙여넣기 분류 한 줄 */
export interface CaptureItem {
  text: string;
  kind: "task" | "memo";
  folderId: string | null;
  source: "rule" | "ai" | "none";
}
