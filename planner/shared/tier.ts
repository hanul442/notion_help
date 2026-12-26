// 분야별 시즌(분기) 티어. 노션 ᴀʀᴇᴀ 의 ꜱᴄᴏʀᴇ·ᴛɪᴇʀ 수식과 같은 규칙으로 직접 세요.
// 노션 수식 값은 관계가 많으면 API에서 부정확할 수 있어서 여기서 다시 계산해요.
import { addDays, dayNumber } from "./dates";
import type { Area, Folder, Snapshot, Task, Upload } from "./types";

export const TIERS = [
  { name: "ɪʀᴏɴ", label: "아이언", cut: 0, color: "var(--tier-iron)" },
  { name: "ʙʀᴏɴᴢᴇ", label: "브론즈", cut: 100, color: "var(--tier-bronze)" },
  { name: "ꜱɪʟᴠᴇʀ", label: "실버", cut: 250, color: "var(--tier-silver)" },
  { name: "ɢᴏʟᴅ", label: "골드", cut: 450, color: "var(--tier-gold)" },
  { name: "ᴘʟᴀᴛɪɴᴜᴍ", label: "플래티넘", cut: 700, color: "var(--tier-platinum)" },
  { name: "ᴅɪᴀᴍᴏɴᴅ", label: "다이아몬드", cut: 1000, color: "var(--tier-diamond)" },
  { name: "ᴍᴀꜱᴛᴇʀ", label: "마스터", cut: 1400, color: "var(--tier-master)" },
] as const;

/** 노션 수식의 할 일 점수: xʟ 80 · ʟ 40 · ᴍ 20 · ꜱ 10 · xꜱ 5 · 크기 없음 10 */
export const SIZE_POINTS = { xl: 80, l: 40, m: 20, s: 10, xs: 5 } as const;
export const FOLDER_DONE_POINTS = 100;
export const HABIT_WEEK_POINTS = 30; // 습관 폴더 할 일 7개마다
export const UPLOAD_POINTS = 40;

export const taskPoints = (t: Pick<Task, "size">) => (t.size ? SIZE_POINTS[t.size] : 10);

/** "2026-Q4" */
export const seasonOf = (d: string) => `${d.slice(0, 4)}-Q${Math.ceil(+d.slice(5, 7) / 3)}`;
export function seasonRange(season: string): { start: string; end: string } {
  const y = +season.slice(0, 4);
  const q = +season.slice(-1);
  const start = `${y}-${String((q - 1) * 3 + 1).padStart(2, "0")}-01`;
  const next = q === 4 ? `${y + 1}-01-01` : `${y}-${String(q * 3 + 1).padStart(2, "0")}-01`;
  return { start, end: addDays(next, -1) };
}
export const prevSeason = (season: string) => seasonOf(addDays(seasonRange(season).start, -1));
export const seasonLabel = (season: string) => `${season.slice(0, 4)} ${season.slice(-1)}분기`;
/** 노션 수식과 같은 "남은 일" (다음 분기 첫날까지) */
export const seasonDaysLeft = (today: string) => dayNumber(addDays(seasonRange(seasonOf(today)).end, 1)) - dayNumber(today);

export interface TierInfo {
  idx: number;
  name: string;
  label: string;
  color: string;
  score: number;
  next: (typeof TIERS)[number] | null;
  toNext: number;
  pct: number; // 다음 티어까지 채운 비율 0~100
}
export function tierOf(score: number): TierInfo {
  let idx = 0;
  TIERS.forEach((t, i) => score >= t.cut && (idx = i));
  const t = TIERS[idx];
  const next = TIERS[idx + 1] ?? null;
  const pct = next ? Math.round(((score - t.cut) / (next.cut - t.cut)) * 100) : 100;
  return { idx, name: t.name, label: t.label, color: t.color, score, next, toNext: next ? next.cut - score : 0, pct };
}

export interface AreaScore {
  area: Area;
  score: number;
  tasks: number; // 끝낸 할 일 점수
  folders: number; // 다 끝낸 폴더 점수
  habits: number; // 습관 폴더 점수
  uploads: number; // 업로드 점수
  doneTasks: number;
  doneFolders: number;
  tier: TierInfo;
}

const inSeason = (d: string | null, season: string) => !!d && seasonOf(d) === season;

/** 한 분야의 시즌 점수. 노션 ꜱᴄᴏʀᴇ 수식과 같은 규칙이에요. */
export function areaScore(area: Area, folders: Folder[], tasks: Task[], uploads: Upload[], season: string): AreaScore {
  const kids = (ids: Set<string>) => folders.filter((f) => f.parentId && ids.has(f.parentId));
  const f0 = folders.filter((f) => f.areaId === area.id);
  const f1 = kids(new Set(f0.map((f) => f.id)));
  const f2 = kids(new Set(f1.map((f) => f.id)));
  const all = [...new Map([...f0, ...f1, ...f2].map((f) => [f.id, f])).values()];
  const pf = all.filter((f) => !f.habits);
  const hf = all.filter((f) => f.habits);
  const habitIds = new Set(folders.filter((f) => f.habits).map((f) => f.id));
  const pfIds = new Set(pf.map((f) => f.id));

  const mine = tasks.filter((t) => (t.areaId === area.id || (t.folderId && pfIds.has(t.folderId))) && !(t.folderId && habitIds.has(t.folderId)));
  const doneTasks = mine.filter((t) => inSeason(t.completedAt, season));
  const taskPts = doneTasks.reduce((s, t) => s + taskPoints(t), 0);

  // 폴더와 바로 아래 폴더의 할 일이 모두 끝났고, 마지막으로 끝낸 날이 이번 시즌이면 +100
  const doneFolders = pf.filter((f) => {
    const ids = new Set([f.id, ...folders.filter((g) => g.parentId === f.id).map((g) => g.id)]);
    const ft = tasks.filter((t) => t.folderId && ids.has(t.folderId));
    if (!ft.length || !ft.every((t) => t.completedAt)) return false;
    const last = ft.map((t) => t.completedAt!).sort().at(-1)!;
    return inSeason(last, season);
  }).length;

  const habitPts = hf.reduce((s, f) => s + Math.floor(tasks.filter((t) => t.folderId === f.id && inSeason(t.completedAt, season)).length / 7) * HABIT_WEEK_POINTS, 0);
  const ups = uploads.filter((u) => u.areaIds.includes(area.id) && inSeason(u.date, season)).length;

  const score = taskPts + doneFolders * FOLDER_DONE_POINTS + habitPts + ups * UPLOAD_POINTS;
  return { area, score, tasks: taskPts, folders: doneFolders * FOLDER_DONE_POINTS, habits: habitPts, uploads: ups * UPLOAD_POINTS, doneTasks: doneTasks.length, doneFolders, tier: tierOf(score) };
}

/** 모든 분야 점수, 높은 순 */
export function seasonScores(s: Pick<Snapshot, "areas" | "folders" | "tasks"> & { uploads?: Upload[] }, season: string): AreaScore[] {
  return s.areas
    .map((a) => areaScore(a, s.folders, s.tasks, s.uploads ?? [], season))
    .sort((a, b) => b.score - a.score || a.area.name.localeCompare(b.area.name));
}

/** 하루 기록용: 분야 id → 점수 */
export const scoreMap = (scores: AreaScore[]) => Object.fromEntries(scores.map((x) => [x.area.id, x.score]));

/** 이 할 일을 끝내면 어느 분야에 몇 점이 붙는지 (습관 폴더 할 일은 7개 단위라 빼요) */
export function pointsFor(t: Task, folders: Folder[]): number | null {
  const f = folders.find((x) => x.id === t.folderId);
  if (f?.habits) return null;
  if (!t.areaId && !f) return null;
  return taskPoints(t);
}
