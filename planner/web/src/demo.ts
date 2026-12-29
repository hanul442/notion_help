// 미리보기 전용: 노션·Worker 없이 지어낸 예시 데이터로 화면을 돌려 봐요.
// `npm run build:demo` 에서만 들어가요. 실제 배포에는 안 들어가요.
import { addDays, localDay } from "../../shared/dates";
import { applyTaskPatch } from "../../shared/patch";
import { mergeResults, ruleClassify, splitLines } from "../../shared/classify";
import { HABIT_LABEL, type DayReview, type Folder, type HabitKey, type Memo, type PeriodReview, type Snapshot, type Task, type Upload } from "../../shared/types";
import { weekStart } from "../../shared/dates";
import { scoreMap, seasonOf, seasonScores } from "../../shared/tier";
import { movedOut, trashPlan, type TrashItem } from "../../shared/trash";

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
  // 노드 연결 화면용 하위 폴더
  folders.push({ id: "f1a", name: "케이스 스터디", goal: "", areaId: "a1", parentId: "f1", start: addDays(today, -10), end: addDays(today, 12), habits: false });
  folders.push({ id: "f1b", name: "포트폴리오 사이트", goal: "", areaId: "a1", parentId: "f1", start: addDays(today, -4), end: addDays(today, 22), habits: false });
  folders.push({ id: "f5a", name: "수강신청", goal: "", areaId: "a0", parentId: "f5", start: addDays(today, -3), end: addDays(today, 40), habits: false });
  folders.push({ id: "fh", name: "운동 주 3회", goal: "", areaId: "a3", parentId: null, start: null, end: null, habits: true });
  for (const [k, a] of [["water", 3], ["read", 7], ["longform", 5], ["english", 7]] as const) folders.push({ id: `fh-${k}`, name: `${HABIT_LABEL[k]} 매일`, goal: "", areaId: `a${a}`, parentId: null, start: null, end: null, habits: true });
  folders.push({ id: "fd", name: "자격증 서류", goal: "", areaId: "a6", parentId: null, start: addDays(today, -30), end: addDays(today, -5), habits: false }); // 끝난 프로젝트 예시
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
      folderId: fdef[i % fdef.length] ? `f${i % fdef.length}` : null,
      areaId: null,
      parentId: null,
    });
  }
  for (const [i, t] of tasks.entries()) {
    if (t.folderId === "f1") t.folderId = ["f1", "f1a", "f1b"][i % 3];
    if (t.folderId === "f5" && i % 2) t.folderId = "f5a";
  }
  // 습관 폴더 할 일(운동 기록)과 다 끝낸 폴더 하나
  for (let i = 0; i < 22; i++) {
    const d = addDays(today, -i * 3);
    tasks.push({ id: `th${i}`, name: "운동", createdAt: d, state: "완료", now: false, deadline: null, firstDeadline: null, completedAt: d, size: null, folderId: "fh", areaId: null, parentId: null });
  }
  for (let i = 0; i < 3; i++) {
    const d = addDays(today, -4 - i);
    tasks.push({ id: `td${i}`, name: `서류 ${i + 1}`, createdAt: addDays(d, -3), state: "완료", now: false, deadline: d, firstDeadline: d, completedAt: d, size: "s", folderId: "fd", areaId: null, parentId: null });
  }
  tasks.push({ id: "ta", name: "가계부 정리", createdAt: addDays(today, -2), state: "할 일", now: false, deadline: addDays(today, 2), firstDeadline: addDays(today, 2), completedAt: null, size: "m", folderId: null, areaId: "a2", parentId: null });
  const uploads: Upload[] = [0, 9, 20, 41].map((k, i) => ({ id: `u${i}`, date: addDays(today, -k), areaIds: [i % 2 ? "a5" : "a1"] }));
  const days: DayReview[] = [];
  for (let i = 364; i >= 0; i--) {
    const n = i === 0 ? 2 : Math.floor(rnd() * 6);
    const e = i === 0 ? null : (["풀", "보통", "보통", "저전력"] as const)[Math.floor(rnd() * 4)];
    // 저전력 날은 물·영어만 한 날로
    const h = e === "저전력" ? { water: true, read: false, longform: false, english: true, workout: false } : { water: n > 0, read: n > 1, longform: n > 2, english: n > 3, workout: n > 4 };
    days.push({ id: `r${i}`, date: addDays(today, -i), keep: i === 1 ? "계획한 공부 다 끝냄" : "", problem: "", try: "", habits: h, energy: e });
  }
  const history = Array.from({ length: 14 }, (_, k) => {
    const i = 13 - k;
    const d = addDays(today, -i);
    const past = { areas, folders, uploads: uploads.filter((u) => u.date <= d), tasks: tasks.filter((t) => t.createdAt <= d).map((t) => (t.completedAt && t.completedAt > d ? { ...t, completedAt: null, state: "할 일" as const } : t)) };
    return { date: d, inbox: 3 + (i % 4), todo: 30 - i, doing: 4 + (i % 3), blocked: 2, overdue: 6 - (i % 5), done: 40 + k * 2, scores: scoreMap(seasonScores(past, seasonOf(today))) };
  });
  const memos: Memo[] = [
    { id: "m1", name: "그래프 보는 게 동기부여인 듯", type: "아이디어", createdAt: addDays(today, -1), folderId: null },
    { id: "m2", name: "첫 화면 레퍼런스 모아 두기", type: "레퍼런스", createdAt: addDays(today, -2), folderId: "f1" },
  ];
  const ws = weekStart(today);
  const ms = `${today.slice(0, 7)}-01`;
  const mEnd = addDays(`${today.slice(0, 4)}-${String(+today.slice(5, 7) + 1).padStart(2, "0")}-01`.replace(/-13-/, "-01-"), -1);
  const pr = (id: string, kind: PeriodReview["kind"], name: string, start: string, end: string, o: Partial<PeriodReview> = {}): PeriodReview => ({ id, kind, name, start, end, keep: "", problem: "", try: "", highlight: "", score: null, done: false, tier: "", ...o });
  const periods: PeriodReview[] = [
    pr("pw1", "week", "지난주", addDays(ws, -7), addDays(ws, -1), { keep: "통계 복습 3번 함", score: 7, done: true }),
    pr("pw0", "week", "이번 주", ws, addDays(ws, 6)),
    pr("pm0", "month", today.slice(0, 7), ms, mEnd < ms ? addDays(ms, 30) : mEnd),
    pr("pq0", "quarter", "이번 분기", `${today.slice(0, 4)}-${String(Math.floor((+today.slice(5, 7) - 1) / 3) * 3 + 1).padStart(2, "0")}-01`, today),
    pr("py0", "year", today.slice(0, 4), `${today.slice(0, 4)}-01-01`, `${today.slice(0, 4)}-12-31`),
  ];
  const open = tasks.filter((t) => !t.completedAt).slice(0, 4);
  const focus = [0, 0, 1, 2, 4, 5].map((k, i) => ({ id: `fo-${i}`, taskId: open[i % open.length]?.id ?? null, date: addDays(today, -k), minutes: 25 }));
  return { version: 4, builtAt: new Date().toISOString(), today, areas, folders, tasks, memos, uploads, periods, days, history, focus };
}

export function installDemo() {
  const snap = makeDemo();
  let n = 0;
  // 미리보기 휴지통: 지운 것 그대로 들고 있다가 되살려요.
  const bin = new Map<string, { folders: Folder[]; tasks: Task[]; moved: Task[]; memos: Memo[] }>();
  snap.trash = [];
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
      // 습관 폴더 할 일 맞추기 (실제 Worker와 같은 규칙)
      for (const [k, v] of Object.entries(body.habits ?? {})) {
        const fid = k === "workout" ? "fh" : `fh-${k}`;
        snap.tasks = snap.tasks.filter((t) => !(t.folderId === fid && t.completedAt === snap.today));
        if (v) snap.tasks.push(mk(`${HABIT_LABEL[k as HabitKey]} ${snap.today}`, { folderId: fid, completedAt: snap.today, state: "완료" }));
      }
      const habitIds = new Set(snap.folders.filter((f) => f.habits).map((f) => f.id));
      return ok({ review: snap.days.find((d) => d.date === snap.today), tasks: snap.tasks.filter((t) => t.folderId && habitIds.has(t.folderId) && t.completedAt === snap.today) });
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
    const rv = p.match(/^\/api\/reviews\/(.+)$/);
    if (method === "PATCH" && rv) {
      snap.periods = snap.periods.map((x) => (x.id === rv[1] ? { ...x, ...body } : x));
      return ok({ review: snap.periods.find((x) => x.id === rv[1]) });
    }
    if (method === "PATCH" && p.startsWith("/api/memos/")) {
      snap.memos = snap.memos.filter((m) => !p.endsWith(m.id));
      return ok({ ok: true });
    }
    if (method === "POST" && p === "/api/folders") {
      const f = { id: `nf${++n}`, name: body.name, goal: body.goal ?? "", areaId: body.areaId ?? null, parentId: body.parentId ?? null, start: body.start ?? null, end: body.end ?? null, habits: !!body.habits };
      snap.folders.push(f);
      return ok({ folder: f }, 201);
    }
    const fo = p.match(/^\/api\/folders\/(.+)$/);
    if (method === "PATCH" && fo) {
      snap.folders = snap.folders.map((f) => (f.id === fo[1] ? { ...f, ...body } : f));
      return ok({ folder: snap.folders.find((f) => f.id === fo[1]) });
    }
    if (method === "POST" && p === "/api/focus") {
      const f = { id: `fo${++n}`, taskId: body.taskId ?? null, date: snap.today, minutes: body.minutes };
      snap.focus = [...(snap.focus ?? []), f];
      return ok({ focus: f }, 201);
    }
    if (method === "POST" && p === "/api/ai/ask") {
      await new Promise((r) => setTimeout(r, 1400));
      const open = snap.tasks.filter((t) => !t.completedAt).slice(0, 3).map((t) => t.name);
      const answers: Record<string, string> = {
        today: `미리보기라 예시로 답해요.\n1. ${open[0] ?? "가장 급한 일"}: 마감이 가장 가까워요.\n2. ${open[1] ?? "두 번째 일"}: 30분이면 끝나는 작은 일이에요.\n3. ${open[2] ?? "세 번째 일"}: 오후에 집중 타이머로 한 번.`,
        week: "미리보기라 예시로 답해요.\n잘한 점: 습관을 5일 이어 갔어요.\n걸리는 점: 마감 지난 일이 2개 쌓였어요.\n다음 주: 월요일 아침에 밀린 일부터 정리해 봐요.",
        split: `미리보기라 예시로 답해요.\n1. 자료 모으기 (30분)\n2. 뼈대 적기 (20분)\n3. 초안 쓰기 (45분)\n4. 다시 읽고 고치기 (20분)`,
        free: "미리보기라 실제 AI 대신 예시로 답해요. 배포된 앱에서는 Cloudflare 무료 AI가 플래너를 보고 답해요.",
      };
      return ok({ answer: answers[body.mode] ?? answers.free });
    }
    if (method === "POST" && p === "/api/trash") {
      const plan = trashPlan(snap.folders, snap.tasks, body.kind, body.id, !!body.keepTasks);
      const me = body.kind === "task" ? snap.tasks.find((t) => t.id === body.id) : snap.folders.find((f) => f.id === body.id);
      if (!me) return ok({ error: "찾지 못했어요." }, 404);
      if (plan.folderIds.some((id) => snap.folders.find((f) => f.id === id)?.habits)) return ok({ error: "습관 폴더는 지울 수 없어요. 습관 폴더 표시를 먼저 끄면 지울 수 있어요." }, 400);
      const fs = new Set(plan.folderIds);
      const ts = new Set(plan.taskIds);
      const mv = new Set(plan.moveIds);
      const areaOf = (fid: string | null) => snap.folders.find((f) => f.id === fid)?.areaId ?? snap.folders.find((f) => f.id === snap.folders.find((x) => x.id === fid)?.parentId)?.areaId ?? null;
      const entry = { folders: snap.folders.filter((f) => fs.has(f.id)), tasks: snap.tasks.filter((t) => ts.has(t.id)), moved: snap.tasks.filter((t) => mv.has(t.id)), memos: snap.memos.filter((m) => m.folderId && fs.has(m.folderId)) };
      snap.folders = snap.folders.filter((f) => !fs.has(f.id));
      snap.tasks = snap.tasks.filter((t) => !ts.has(t.id)).map((t) => (mv.has(t.id) ? movedOut(t, areaOf(t.folderId)) : t));
      snap.memos = snap.memos.map((m) => (m.folderId && fs.has(m.folderId) ? { ...m, folderId: null } : m));
      const item: TrashItem = { id: `tr${++n}`, kind: body.kind, name: me.name, deletedAt: snap.today, tasks: entry.tasks.length, folders: entry.folders.length };
      bin.set(item.id, entry);
      snap.trash = [item, ...(snap.trash ?? [])];
      return ok({ item, moved: mv.size }, 201);
    }
    const tr = p.match(/^\/api\/trash\/(.+)\/(restore|purge)$/);
    if (method === "POST" && (tr || p === "/api/trash/empty")) {
      const ids = tr ? [tr[1]] : [...bin.keys()];
      for (const id of ids) {
        const e = bin.get(id);
        if (e && tr?.[2] === "restore") {
          snap.folders.push(...e.folders);
          snap.tasks.push(...e.tasks);
          snap.tasks = snap.tasks.map((t) => e.moved.find((m) => m.id === t.id && !t.folderId) ?? t);
          snap.memos = snap.memos.map((m) => e.memos.find((x) => x.id === m.id && !m.folderId) ?? m);
        }
        bin.delete(id);
      }
      snap.trash = (snap.trash ?? []).filter((t) => !ids.includes(t.id));
      return ok({ ok: true });
    }
    if (method === "POST" && p === "/api/import") return ok({ error: "미리보기에서는 가져오기를 할 수 없어요." }, 400);
    return ok({ error: "없는 주소예요." }, 404);
  };
}
