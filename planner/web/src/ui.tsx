import { pointsFor } from "../../shared/tier";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { HABIT_KEYS, HABIT_LABEL, MIN_HABITS, SIZE_LABEL, SIZE_ORDER, STATES, type CaptureItem, type Folder, type Snapshot, type Task } from "../../shared/types";
import { isDone, isOverdue, isPostponed, stateOf } from "../../shared/analytics";
import { dayNumber } from "../../shared/dates";
import type { Store } from "./store";
import { trashPlan } from "../../shared/trash";
import { store as ls } from "./storage";

const DRAFT_KEY = "hangeoreum:capture-draft";

/** 받침에 맞춰 을/를 (한글이 아니면 을(를)) */
export function eulReul(word: string): string {
  const c = word.trim().slice(-1).charCodeAt(0);
  if (!(c >= 0xac00 && c <= 0xd7a3)) return /[0-9a-z]$/i.test(word.trim()) ? "을(를)" : "를";
  return (c - 0xac00) % 28 ? "을" : "를";
}

// ── 숫자가 0에서 올라가는 효과 (움직임 줄이기면 바로 보여 줘요) ──
const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
export function CountUp({ value, decimals = 0, ms = 700 }: { value: number; decimals?: number; ms?: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(0);
  useEffect(() => {
    if (typeof requestAnimationFrame !== "function" || reduced()) return setShown(value);
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      setShown(a + (value - a) * e);
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  const f = 10 ** decimals;
  return <>{(Math.round(shown * f) / f).toLocaleString("ko-KR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}</>;
}

// ── 아이콘 ──
const paths: Record<string, string> = {
  home: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
  folder: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  repeat: "M4 12V9a3 3 0 0 1 3-3h11l-3-3M20 12v3a3 3 0 0 1-3 3H6l3 3",
  sliders: "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4",
  chart: "M4 19h16M7 16V10M12 16V6M17 16v-4",
  book: "M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h10",
  dots: "M5 12h.01M12 12h.01M19 12h.01",
  plus: "M12 5v14M5 12h14",
  check: "M5 12l5 5 9-10",
  refresh: "M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6",
  sun: "M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  clip: "M9 4h6v3H9zM7 6H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-1M12 11v6M9 14h6",
  back: "M15 5l-7 7 7 7",
  x: "M6 6l12 12M18 6 6 18",
  moon: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z",
  auto: "M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18",
  play: "M8 5v14l11-7z",
  pause: "M8 5v14M16 5v14",
  stop: "M7 7h10v10H7z",
  timer: "M12 8v5l3 2M9 2h6M12 4a9 9 0 1 0 0 18 9 9 0 0 0 0-18z",
  ring: "M12 4c5 0 9 3.6 9 8s-4 8-9 8-9-3.6-9-8 4-8 9-8zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  nodes: "M6 6h4v4H6zM14 14h4v4h-4zM14 4h4v4h-4zM10 8h4M8 10v6h6",
  line: "M3 12h18M7 8v8M12 6v12M17 9v6",
  out: "M7 17 17 7M9 7h8v8",
};
export const Icon = ({ name, size }: { name: string; size?: number }) => (
  <svg className="ico" viewBox="0 0 24 24" style={size ? { width: size, height: size } : undefined} aria-hidden="true">
    <path d={paths[name]} />
  </svg>
);

// ── 날짜 글자 ──
const WD = ["월", "화", "수", "목", "금", "토", "일"];
export const fmtDay = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
export const fmtLong = (d: string) => {
  const w = (new Date(d + "T00:00:00Z").getUTCDay() + 6) % 7;
  return `${+d.slice(5, 7)}월 ${+d.slice(8, 10)}일 ${WD[w]}요일`;
};
export const wd = (d: string) => WD[(new Date(d + "T00:00:00Z").getUTCDay() + 6) % 7];
export function dueText(t: Task, today: string): { text: string; cls: string } | null {
  if (!t.deadline) return null;
  const diff = dayNumber(t.deadline) - dayNumber(today);
  if (isDone(t)) return { text: fmtDay(t.deadline), cls: "faint" };
  if (diff < 0) return { text: `${-diff}일 늦음`, cls: "bad" };
  if (diff === 0) return { text: "오늘", cls: "warn" };
  if (diff === 1) return { text: "내일", cls: "warn" };
  return { text: diff <= 7 ? `${diff}일 남음` : fmtDay(t.deadline), cls: "muted" };
}
export const pct = (v: number | null) => (v === null ? "–" : Math.round(v * 100));

// ── 할 일 한 줄 ──
export function TaskRow({ t, store, today, folders, onOpen, extra }: { t: Task; store: Store; today: string; folders?: Folder[]; onOpen: (t: Task) => void; extra?: ReactNode }) {
  const done = isDone(t);
  const due = dueText(t, today);
  const folder = folders?.find((f) => f.id === t.folderId);
  return (
    <div className={`row${done ? " done" : ""}`}>
      <button className={`check${done ? " on" : ""}`} aria-label={done ? "완료 취소" : "완료"} onClick={() => store.patchTask(t.id, { done: !done })}>
        {done && <Icon name="check" size={16} />}
      </button>
      <div className="grow" role="button" tabIndex={0} onClick={() => onOpen(t)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onOpen(t)} style={{ cursor: "pointer" }}>
        <div className="title">{t.name || "(이름 없음)"}</div>
        <div className="meta">
          {[folder?.name, t.size ? SIZE_LABEL[t.size] : null, stateOf(t) !== "할 일" && !done ? stateOf(t) : null].filter(Boolean).join(" · ")}
          {due && <span className={due.cls}>{(folder || t.size ? " · " : "") + due.text}</span>}
          {isPostponed(t) && !done && <span className="warn"> · 연기됨</span>}
        </div>
      </div>
      {!done && folders && pointsFor(t, folders) !== null && <span className="pts">+{pointsFor(t, folders)}</span>}
      {extra}
    </div>
  );
}

// ── 할 일 고치기 시트 ──
export function TaskSheet({ t, snap, store, onClose }: { t: Task; snap: Snapshot; store: Store; onClose: () => void }) {
  const task = snap.tasks.find((x) => x.id === t.id) ?? t;
  const st = stateOf(task);
  const folders = snap.folders.filter((f) => !f.habits).sort((a, b) => a.name.localeCompare(b.name, "ko"));
  const [ask, setAsk] = useState(false);
  const subs = trashPlan(snap.folders, snap.tasks, "task", task.id).taskIds.length - 1;
  return (
    <Sheet onClose={onClose} title={task.name || "(이름 없음)"}>
      <div className="field">
        <label htmlFor="tn">이름</label>
        <input id="tn" type="text" defaultValue={task.name} key={task.id} maxLength={200} onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== task.name && store.patchTask(task.id, { name: e.target.value.trim() })} />
      </div>
      <div className="field">
        <label>상태</label>
        <div className="chips">
          {STATES.map((s) => (
            <button key={s} className={`chip${st === s ? " on" : ""}`} onClick={() => store.patchTask(task.id, { state: s })}>
              {s}
            </button>
          ))}
        </div>
        {isOverdue(task, snap.today) && <div className="bad" style={{ fontSize: 12, marginTop: 6 }}>마감이 지났어요.</div>}
      </div>
      <div className="field">
        <label>지금 할 것</label>
        <button className={`chip${task.now ? " on" : ""}`} onClick={() => store.patchTask(task.id, { now: !task.now })}>
          {task.now ? "지금 할 것에 있어요" : "지금 할 것에 넣기"}
        </button>
      </div>
      <div className="field">
        <label htmlFor="due">마감{task.firstDeadline && task.firstDeadline !== task.deadline ? ` (처음 마감 ${fmtDay(task.firstDeadline)})` : ""}</label>
        <input id="due" type="date" value={task.deadline ?? ""} onChange={(e) => store.patchTask(task.id, { deadline: e.target.value || null })} />
      </div>
      <div className="field">
        <label>크기</label>
        <div className="chips">
          {SIZE_ORDER.map((s) => (
            <button key={s} className={`chip${task.size === s ? " on" : ""}`} onClick={() => store.patchTask(task.id, { size: task.size === s ? null : s })}>
              {SIZE_LABEL[s]}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <label htmlFor="fd">폴더</label>
        <select id="fd" value={task.folderId ?? ""} onChange={(e) => store.patchTask(task.id, { folderId: e.target.value || null })}>
          <option value="">폴더 없음</option>
          {folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </div>
      {ask ? (
        <div className="confirm-box" role="alertdialog" aria-label="할 일 지우기">
          <p>
            이 할 일{subs > 0 ? `과 하위 할 일 ${subs}개를` : "을"} 휴지통으로 옮길까요? 30일 안에는 관리 → 휴지통에서 되살릴 수 있어요.
          </p>
          <div className="confirm-actions">
            <button className="btn ghost" onClick={() => setAsk(false)}>
              그만두기
            </button>
            <button
              className="btn danger"
              onClick={() => {
                onClose();
                void store.trash("task", task.id);
              }}
            >
              휴지통으로
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 8, justifyContent: "space-between", marginTop: 8 }}>
          <button className="btn ghost danger-text" onClick={() => setAsk(true)}>
            지우기
          </button>
          <button className="btn primary" onClick={onClose}>
            닫기
          </button>
        </div>
      )}
    </Sheet>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", gap: 12 }}>
          <h3>{title}</h3>
          <button className="iconbtn" aria-label="닫기" onClick={onClose}>
            <Icon name="x" size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ── 오늘 습관 체크 ──
export function HabitToggles({ snap, store }: { snap: Snapshot; store: Store }) {
  const today = snap.days.find((d) => d.date === snap.today);
  // 오늘 회고 페이지가 아직 없어도 체크할 수 있어요. 처음 누를 때 Worker가 페이지를 만들어요(몇 초 걸려요).
  const on = (k: (typeof HABIT_KEYS)[number]) => !!today?.habits[k];
  const low = today?.energy === "저전력";
  return (
    <>
      <div className="chips">
        {HABIT_KEYS.map((k) => {
          const rest = low && !MIN_HABITS.includes(k) && !on(k);
          return (
            <button key={k} className={`chip${on(k) ? " on" : ""}${rest ? " rest" : ""}`} aria-pressed={on(k)} onClick={() => store.toggleHabit(k, !on(k))}>
              {on(k) ? "✓ " : ""}
              {HABIT_LABEL[k]}
              {rest && <span className="rest-tag">쉼</span>}
            </button>
          );
        })}
      </div>
      {low && <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>저전력 날이라 물·영어만 하면 연속 기록이 이어져요. 나머지는 오늘 쉬어요.</div>}
      {!today && <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>오늘 회고 페이지가 아직 없어서, 처음 누를 때 만들어요.</div>}
    </>
  );
}

// ── 폴더 만들기·고치기 (노션 대신) ──
export function FolderSheet({ folder, snap, store, onClose, parentId }: { folder: Folder | null; snap: Snapshot; store: Store; onClose: () => void; parentId?: string | null }) {
  const [f, setF] = useState<Omit<Folder, "id">>({
    name: folder?.name ?? "",
    goal: folder?.goal ?? "",
    areaId: folder?.areaId ?? snap.areas[0]?.id ?? null,
    parentId: folder?.parentId ?? parentId ?? null,
    start: folder?.start ?? null,
    end: folder?.end ?? null,
    habits: folder?.habits ?? false,
  });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const parents = snap.folders.filter((x) => x.id !== folder?.id && !x.habits).sort((a, b) => a.name.localeCompare(b.name, "ko"));
  const bad = !f.name.trim() ? "이름을 적어 주세요." : f.start && f.end && f.end < f.start ? "끝나는 날이 시작하는 날보다 빨라요." : null;
  const save = async () => {
    if (bad) return;
    setBusy(true);
    const done = await store.saveFolder(folder?.id ?? null, { ...f, name: f.name.trim(), goal: f.goal.trim() });
    setBusy(false);
    if (done) onClose();
  };
  const [ask, setAsk] = useState(false);
  const plan = folder ? trashPlan(snap.folders, snap.tasks, "folder", folder.id) : null;
  const subFolders = plan ? plan.folderIds.length - 1 : 0;
  const inside = plan ? plan.taskIds.length : 0;
  const remove = (keepTasks: boolean) => {
    if (!folder) return;
    onClose();
    void store.trash("folder", folder.id, keepTasks);
  };
  return (
    <Sheet onClose={onClose} title={folder ? "폴더 고치기" : "새 폴더"}>
      <div className="field">
        <label htmlFor="fn">이름</label>
        <input id="fn" type="text" value={f.name} maxLength={100} onChange={(e) => set("name", e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="fg">목표</label>
        <input id="fg" type="text" value={f.goal} maxLength={300} onChange={(e) => set("goal", e.target.value)} placeholder="이 폴더로 이루고 싶은 것 한 줄" />
      </div>
      <div className="field">
        <label htmlFor="fa">분야</label>
        <select id="fa" value={f.areaId ?? ""} onChange={(e) => set("areaId", e.target.value || null)}>
          <option value="">분야 없음</option>
          {snap.areas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="fp">위 폴더</label>
        <select id="fp" value={f.parentId ?? ""} onChange={(e) => set("parentId", e.target.value || null)}>
          <option value="">맨 위</option>
          {parents.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </div>
      <div className="field" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <div>
          <label htmlFor="fs">시작</label>
          <input id="fs" type="date" value={f.start ?? ""} onChange={(e) => set("start", e.target.value || null)} />
        </div>
        <div>
          <label htmlFor="fe">마감</label>
          <input id="fe" type="date" value={f.end ?? ""} onChange={(e) => set("end", e.target.value || null)} />
        </div>
      </div>
      <div className="field">
        <button className={`chip${f.habits ? " on" : ""}`} aria-pressed={f.habits} onClick={() => set("habits", !f.habits)}>
          {f.habits ? "✓ 습관 폴더" : "습관 폴더로 쓰기"}
        </button>
      </div>
      {bad && f.name && <div className="warn" style={{ fontSize: 13, marginBottom: 8 }}>{bad}</div>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button className="btn ghost" onClick={onClose}>
          그만두기
        </button>
        <button className="btn primary" disabled={!!bad || busy} onClick={save}>
          {busy ? "저장하는 중…" : folder ? "저장" : "만들기"}
        </button>
      </div>
      {folder && !folder.habits && !ask && (
        <div className="danger-line">
          <button className="btn ghost danger-text" onClick={() => setAsk(true)}>
            폴더 지우기
          </button>
        </div>
      )}
      {folder && ask && (
        <div className="confirm-box" role="alertdialog" aria-label="폴더 지우기">
          <p>
            {folder.name} 폴더를 휴지통으로 옮길까요?
            {subFolders > 0 ? ` 하위 폴더 ${subFolders}개도 같이 옮겨요.` : ""}
            {inside > 0 ? ` 안에 할 일이 ${inside}개 있어요.` : ""} 30일 안에는 관리 → 휴지통에서 되살릴 수 있어요.
          </p>
          <div className="confirm-actions">
            <button className="btn ghost" onClick={() => setAsk(false)}>
              그만두기
            </button>
            {inside > 0 ? (
              <>
                <button className="btn" onClick={() => remove(true)}>
                  할 일은 보관함으로
                </button>
                <button className="btn danger" onClick={() => remove(false)}>
                  할 일까지 지우기
                </button>
              </>
            ) : (
              <button className="btn danger" onClick={() => remove(false)}>
                휴지통으로
              </button>
            )}
          </div>
        </div>
      )}
      {folder?.habits && <div className="meta" style={{ marginTop: 12 }}>습관 폴더는 지울 수 없어요. 습관 폴더 표시를 끄고 저장하면 지울 수 있어요.</div>}
    </Sheet>
  );
}

// ── 수집: 붙여넣기 → 나누기 → 확인 → 넣기 ──
export function CaptureSheet({ snap, store, onClose }: { snap: Snapshot; store: Store; onClose: () => void }) {
  // 시트를 실수로 닫아도 붙여넣은 글이 남아 있게 기기에 잠깐 저장해요.
  const [text, setTextRaw] = useState(() => ls.get(DRAFT_KEY) ?? "");
  const setText = (v: string) => (setTextRaw(v), v ? ls.set(DRAFT_KEY, v) : ls.remove(DRAFT_KEY));
  const [items, setItems] = useState<CaptureItem[] | null>(null);
  const [ai, setAi] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const folders = snap.folders.filter((f) => !f.habits).sort((a, b) => a.name.localeCompare(b.name, "ko"));

  const split = async () => {
    if (!text.trim()) {
      setErr("붙여넣을 내용을 먼저 적어 주세요.");
      return;
    }
    setBusy(true);
    setErr("");
    try {
      const r = await store.classify(text);
      setItems(r.items);
      setAi(
        r.ai === "used"
          ? "무료 AI와 규칙으로 나눴어요. 틀린 것만 고쳐 주세요."
          : r.ai === "skipped"
            ? "규칙만으로 다 나눴어요."
            : r.ai === "offline"
              ? "지금 인터넷이 안 돼서 폰에서 규칙으로만 나눴어요. 넣기를 누르면 폰에 두었다가 연결되면 보내요."
              : "AI가 지금 안 돼서 규칙으로만 나눴어요. 못 정한 줄은 할 일로 보관함에 들어가요.",
      );
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    if (!items?.length) return;
    setBusy(true);
    setErr("");
    try {
      const r = await store.commit(items.map(({ text, kind, folderId }) => ({ text, kind, folderId })));
      if (r.failed) {
        // 넣은 줄은 빼고 못 넣은 줄만 남겨서, 다시 눌러도 두 번 들어가지 않게 해요.
        const keep = new Set(r.failedIdx ?? []);
        setItems((xs) => (r.failedIdx ? xs!.filter((_, j) => keep.has(j)) : xs));
        setErr(`${r.failed}줄은 넣지 못했어요. 남은 줄만 다시 넣을 수 있어요.`);
      } else {
        setText("");
        onClose();
        if (r.queued) store.setError(`인터넷이 안 돼서 ${r.queued}줄을 폰에 두었어요. 연결되면 알아서 보내요.`);
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const set = (i: number, p: Partial<CaptureItem>) => setItems((xs) => xs!.map((x, j) => (j === i ? { ...x, ...p } : x)));

  return (
    <Sheet title="떠오른 것 넣기" onClose={onClose}>
      {!items ? (
        <>
          <div className="field">
            <label htmlFor="cap">종이에 적은 걸 그대로 붙여넣어요. 한 줄에 하나씩.</label>
            <textarea id="cap" rows={8} value={text} aria-describedby="cap-err" onChange={(e) => (setText(e.target.value), setErr(""))} placeholder={"- 통계 2주차 문제 풀기\n#포트폴리오 빨간 칸 채우기\n그래프 보는 게 동기부여인 듯"} />
            <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
              줄 앞에 "-"를 쓰면 할 일, "*"를 쓰면 메모예요. "#폴더이름"을 쓰면 그 폴더로 가요.
            </div>
          </div>
          <div id="cap-err" className="bad" aria-live="polite" style={{ fontSize: 13, minHeight: 18 }}>
            {err}
          </div>
          <button className="btn primary" style={{ width: "100%" }} disabled={busy} onClick={split}>
            {busy ? "나누는 중…" : "나누기"}
          </button>
        </>
      ) : (
        <>
          <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>
            {ai}
          </div>
          {items.map((it, i) => (
            <div key={i} className="row" style={{ alignItems: "flex-start", flexDirection: "column", gap: 6 }}>
              <input type="text" aria-label="내용" value={it.text} onChange={(e) => set(i, { text: e.target.value })} />
              <div style={{ display: "flex", gap: 6, width: "100%", alignItems: "center" }}>
                <div className="chips" style={{ flex: "none" }}>
                  <button className={`chip${it.kind === "task" ? " on" : ""}`} onClick={() => set(i, { kind: "task" })}>
                    할 일
                  </button>
                  <button className={`chip${it.kind === "memo" ? " on" : ""}`} onClick={() => set(i, { kind: "memo" })}>
                    메모
                  </button>
                </div>
                <select aria-label="폴더" value={it.folderId ?? ""} onChange={(e) => set(i, { folderId: e.target.value || null })}>
                  <option value="">폴더 없음</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
                <button className="iconbtn" aria-label="이 줄 빼기" onClick={() => setItems((xs) => xs!.filter((_, j) => j !== i))}>
                  <Icon name="x" size={16} />
                </button>
              </div>
            </div>
          ))}
          <div className="bad" aria-live="polite" style={{ fontSize: 13, minHeight: 18 }}>
            {err}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn" onClick={() => setItems(null)}>
              다시 붙여넣기
            </button>
            <button className="btn primary" style={{ flex: 1 }} disabled={busy || !items.length} onClick={save}>
              {busy ? "넣는 중…" : `${items.length}개 넣기`}
            </button>
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
            할 일은 보관함으로, 메모는 메모 DB로 들어가요. 관리 화면에서 정리할 수 있어요.
          </div>
        </>
      )}
    </Sheet>
  );
}

/** 접어 두는 카드. 제목을 누르면 펼쳐져요. */
export function Fold({ title, sub, children, open = false }: { title: string; sub?: string; children: ReactNode; open?: boolean }) {
  return (
    <details className="card fold" open={open}>
      <summary>
        <span className="fold-t">{title}</span>
        {sub && <small>{sub}</small>}
        <span className="fold-chev" aria-hidden="true">
          ⌄
        </span>
      </summary>
      <div className="fold-body">{children}</div>
    </details>
  );
}
