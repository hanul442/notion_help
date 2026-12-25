// 미리보기 전용: 노션·Worker 없이 지어낸 예시 데이터로 화면을 돌려 봐요.
// `npm run build:demo` 에서만 들어가요. 실제 배포에는 안 들어가요.
import { addDays, localDay } from "../../shared/dates";
import { applyTaskPatch } from "../../shared/patch";
import { mergeResults, ruleClassify, splitLines } from "../../shared/classify";
import type { DayReview, Folder, Memo, Snapshot, Task } from "../../shared/types";

export function makeDemo(): Snapshot {
  const today = localDay(new Date());
  let seed = 7;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const areas = ["학교", "일", "돈", "몸", "사람", "취향", "집", "성장"].map((name, i) => ({ id: `a${i}`, name }));
  const fdef: [string, number, number | null, number | null][] = [
    ["통계·계량 복습", 0, -25, 64],
    ["포트폴리오", 1, -16, 25],
    ["리서치 서비스 알파", 1, -36, 36],
    ["환송 앨범", 4, -11, 4],
    ["여행 계획", 5, null, null],
    ["복학 준비", 0, -25, 65],
  ];
  const folders: Folder[] = fdef.map(([name, a, s, e], i) => ({ id: `f${i}`, name, goal: "", areaId: `a${a}`, parentId: null, start: s === null ? null : addDays(today, s), end: e === null ? null : addDays(today, e), habits: false }));
  const names = ["개념 정리", "문제 풀기", "초안 쓰기", "자료 찾기", "사진 고르기", "일정 짜기", "피드백 반영"];
  const sizes = ["xs", "s", "m", "l", "xl", null] as const;
  const tasks: Task[] = [];
  for (let i = 0; i < 120; i++) {
    const created = addDays(today, -Math.floor(rnd() * 60));
    const doneDay = rnd() < 0.55 ? addDays(created, Math.floor(rnd() * 20)) : null;
    const done = doneDay && doneDay <= today ? doneDay : null;
    const first = rnd() < 0.7 ? addDays(created, 3 + Math.floor(rnd() * 30)) : null;
    const moved = !!first && rnd() < 0.15;
    const state = done ? "완료" : rnd() < 0.1 ? "보관함" : rnd() < 0.15 ? "진행 중" : rnd() < 0.08 ? "막힘" : "할 일";
    tasks.push({
      id: `t${i}`,
      name: `${names[i % names.length]} ${i + 1}`,
      createdAt: created,
      state,
      now: !done && i % 17 === 0,
      deadline: moved ? addDays(first!, 5) : first,
      firstDeadline: first,
      completedAt: done,
      size: sizes[i % sizes.length],
      folderId: folders[i % folders.length].id,
      areaId: null,
      parentId: null,
    });
  }
  const days: DayReview[] = [];
  for (let i = 364; i >= 0; i--) {
    const n = i === 0 ? 2 : Math.floor(rnd() * 6);
    days.push({ id: `r${i}`, date: addDays(today, -i), keep: i === 1 ? "계획한 공부 다 끝냄" : "", problem: "", try: "", habits: { water: n > 0, read: n > 1, longform: n > 2, english: n > 3, workout: n > 4 } });
  }
  const history = Array.from({ length: 14 }, (_, k) => {
    const i = 13 - k;
    return { date: addDays(today, -i), inbox: 3 + (i % 4), todo: 30 - i, doing: 4 + (i % 3), blocked: 2, overdue: 6 - (i % 5), done: 40 + k * 2 };
  });
  const memos: Memo[] = [
    { id: "m1", name: "그래프 보는 게 동기부여인 듯", type: "아이디어", createdAt: addDays(today, -1), folderId: null },
    { id: "m2", name: "첫 화면 레퍼런스 모아 두기", type: "레퍼런스", createdAt: addDays(today, -2), folderId: "f1" },
  ];
  return { version: 2, builtAt: new Date().toISOString(), today, areas, folders, tasks, memos, days, history };
}

export function installDemo() {
  const snap = makeDemo();
  let n = 0;
  const ok = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, location.href);
    const method = (init?.method ?? "GET").toUpperCase();
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    const p = url.pathname.replace(/^.*\/api\//, "/api/");
    if (p === "/api/snapshot" || p === "/api/refresh") return ok({ ...snap, builtAt: new Date().toISOString() });
    const task = p.match(/^\/api\/tasks\/(.+)$/);
    if (method === "PATCH" && task) {
      const i = snap.tasks.findIndex((t) => t.id === task[1]);
      snap.tasks[i] = applyTaskPatch(snap.tasks[i], body, snap.today);
      return ok({ task: snap.tasks[i] });
    }
    const mk = (name: string, o: Partial<Task> = {}): Task => ({ id: `new${++n}`, name, createdAt: snap.today, state: "할 일", now: false, deadline: null, firstDeadline: null, completedAt: null, size: null, folderId: null, areaId: null, parentId: null, ...o });
    if (method === "POST" && p === "/api/tasks") {
      const t = mk(body.name, { folderId: body.folderId ?? null, now: !!body.now });
      snap.tasks.push(t);
      return ok({ task: t }, 201);
    }
    if (method === "PATCH" && p === "/api/review/today") {
      snap.days = snap.days.map((d) => (d.date === snap.today ? { ...d, ...body, habits: { ...d.habits, ...(body.habits ?? {}) } } : d));
      return ok({ ok: true });
    }
    if (method === "POST" && p === "/api/capture/classify") {
      const rules = splitLines(body.text).map((l) => ruleClassify(l, snap.folders));
      return ok({ items: mergeResults(rules, null), ai: "failed" });
    }
    if (method === "POST" && p === "/api/capture/commit") {
      const tasks: Task[] = [];
      const memos: Memo[] = [];
      for (const it of body.items) {
        if (it.kind === "task") tasks.push(mk(it.text, { state: "보관함", folderId: it.folderId }));
        else memos.push({ id: `mm${++n}`, name: it.text, type: "아이디어", createdAt: snap.today, folderId: it.folderId });
      }
      snap.tasks.push(...tasks);
      snap.memos.unshift(...memos);
      return ok({ tasks, memos, failed: 0 }, 201);
    }
    if (method === "PATCH" && p.startsWith("/api/memos/")) {
      snap.memos = snap.memos.filter((m) => !p.endsWith(m.id));
      return ok({ ok: true });
    }
    return ok({ error: "없는 주소예요." }, 404);
  };
}
