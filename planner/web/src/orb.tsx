import { ThinkingOrb } from "thinking-orbs";
import { DOT_STATES, DotOrb, type OrbState } from "./dotorb";
// 홈 가운데 큰 원. 모양은 셋 중에 골라요(바꿀 수 있어요).
//  · 물: 오늘 진행률만큼 물이 차오르고, 누르면 25분 집중 타이머.
//  · 구슬: 색이 번지는 그라데이션 구슬 여섯 가지(상황마다 바뀜), 누르면 AI에게 묻기. AI 생각 중엔 위에 점 구슬이 돌아요.
//  · 점: 점으로 된 3D 구슬(thinking-orbs, MIT © Jakub Antalik) 아홉 가지, 누르면 AI에게 묻기.
// 타이머는 폰에 저장해 두어서 앱을 닫았다 열어도 이어져요. 끝나면 고른 할 일에 집중 기록을 남겨요.
import { useEffect, useMemo, useRef, useState } from "react";
import { isOpen } from "../../shared/analytics";
import type { Snapshot, Task } from "../../shared/types";
import type { Store } from "./store";
import { store as ls } from "./storage";
import { CountUp, Icon, Sheet } from "./ui";

export const FOCUS_MIN = 25;
const KEY = "hangeoreum:focus";
const LOOK = "hangeoreum:orb-look";
type Look = "water" | "aura" | "dots";

interface Running {
  taskId: string | null;
  startedAt: number; // ms
  pausedAt: number | null;
  pausedMs: number;
  minutes: number;
}

const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 사인파 물결 한 줄 (가로로 두 번 이어 붙여 끊김 없이 흘러가요) */
function wave(amp: number, len: number, width = 400) {
  let d = `M0 0`;
  for (let x = 0; x <= width; x += 8) d += ` L${x} ${(amp * Math.sin((2 * Math.PI * x) / len)).toFixed(2)}`;
  return `${d} L${width} 260 L0 260 Z`;
}

function Water({ level, tone = "sage" }: { level: number; tone?: "sage" | "deep" }) {
  // level 0~1. 0이어도 바닥에 얇게 물이 보이게 해요.
  const y = 200 - Math.max(0.035, Math.min(1, level)) * 200;
  const id = useMemo(() => `w${Math.random().toString(36).slice(2, 8)}`, []);
  return (
    <svg className="orb-svg" viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <clipPath id={`${id}c`}>
          <circle cx="100" cy="100" r="92" />
        </clipPath>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--water-top)" />
          <stop offset="1" stopColor="var(--water-bottom)" />
        </linearGradient>
        <radialGradient id={`${id}s`} cx="0.35" cy="0.28" r="0.8">
          <stop offset="0" stopColor="var(--orb-shine)" />
          <stop offset="0.6" stopColor="transparent" />
        </radialGradient>
      </defs>
      <circle cx="100" cy="100" r="92" className="orb-glass" />
      <g clipPath={`url(#${id}c)`}>
        <g className="orb-level" style={{ transform: `translateY(${y}px)` }}>
          <path className="wave back" d={wave(5, 200)} fill="var(--water-back)" />
          <path className="wave front" d={wave(4, 100)} fill={`url(#${id}g)`} opacity={tone === "deep" ? 1 : 0.92} />
        </g>
        <circle cx="100" cy="100" r="92" fill={`url(#${id}s)`} />
      </g>
      <g className="orb-ticks">
        {Array.from({ length: 72 }, (_, i) => {
          const a = (i / 72) * Math.PI * 2;
          return <circle key={i} cx={100 + 97 * Math.cos(a)} cy={100 + 97 * Math.sin(a)} r={i % 6 === 0 ? 1.3 : 0.75} />;
        })}
      </g>
    </svg>
  );
}

/** 색이 번지는 구슬 여섯 가지 (레퍼런스: 흐린 그라데이션 포스터 구 6장, 색은 사진에서 뽑음).
 *  공통: 아주 흐린 가장자리, 바깥으로 번지는 빛, 둘레의 무지갯빛 테, 물감처럼 섞인 두세 색.
 *  상황마다 바뀌고, 바뀔 땐 1.2초 동안 부드럽게 넘어가요. */
export type Mood = "calm" | "full" | "low" | "think" | "focus" | "done";
export const MOODS: { id: Mood; label: string }[] = [
  { id: "calm", label: "기본" },
  { id: "full", label: "에너지 풀" },
  { id: "low", label: "저전력" },
  { id: "think", label: "AI 생각 중" },
  { id: "focus", label: "집중 타이머" },
  { id: "done", label: "오늘 다 끝냄" },
];
/** 어떤 구슬을 보일지: 집중 중 > AI 생각 중 > 오늘 다 끝냄 > 에너지(풀·저전력) > 기본. */
export function pickMood(o: { running: boolean; thinking: boolean; allDone: boolean; energy: string | null }): Mood {
  if (o.running) return "focus";
  if (o.thinking) return "think";
  if (o.allDone) return "done";
  if (o.energy === "풀") return "full";
  if (o.energy === "저전력") return "low";
  return "calm";
}
/** 점 구슬 모양일 때 상황별로 고르는 점 구슬 (한서님이 바꿀 수 있는 기본값). */
export const DOT_FOR_MOOD: Record<Mood, OrbState> = { calm: "breathing", full: "working", low: "breathing", think: "searching", focus: "weaving", done: "shaping" };
export function Aura({ mood = "calm", small = false }: { mood?: Mood; small?: boolean }) {
  return (
    <span className={`aura-wrap${small ? " small" : ""}`} aria-hidden="true">
      {MOODS.map((m) => (
        <span key={m.id} className={`aura-layer m-${m.id}${m.id === mood ? " on" : ""}`}>
          <span className="aura-halo" />
          <span className="aura" />
        </span>
      ))}
    </span>
  );
}

const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

export function Orb({ snap, store, done, planned }: { snap: Snapshot; store: Store; done: number; planned: number }) {
  const [run, setRun] = useState<Running | null>(() => {
    try {
      return JSON.parse(ls.get(KEY) ?? "null");
    } catch {
      return null;
    }
  });
  const [now, setNow] = useState(() => Date.now());
  const [picking, setPicking] = useState(false);
  const [asking, setAsking] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [peek, setPeek] = useState<Mood | null>(null);
  const [gallery, setGallery] = useState(false);
  const todayEnergy = snap.days.find((d) => d.date === snap.today)?.energy ?? null;
  const mood: Mood = peek ?? pickMood({ running: !!run, thinking, allDone: planned > 0 && done >= planned, energy: todayEnergy });
  const [look, setLookState] = useState<Look>(() => {
    const v = ls.get(LOOK);
    return v === "aura" || v === "dots" ? v : "water";
  });
  const [peekDot, setPeekDot] = useState<OrbState | null>(null);
  const dotState: OrbState = peekDot ?? DOT_FOR_MOOD[mood];
  const setLook = (l: Look) => {
    setLookState(l);
    ls.set(LOOK, l);
  };
  const [finished, setFinished] = useState<string | null>(null);
  const saving = useRef(false);

  useEffect(() => {
    if (run) ls.set(KEY, JSON.stringify(run));
    else ls.remove(KEY);
  }, [run]);
  useEffect(() => {
    if (!run || run.pausedAt) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [run]);

  const total = (run?.minutes ?? FOCUS_MIN) * 60_000;
  const elapsed = run ? (run.pausedAt ?? now) - run.startedAt - run.pausedMs : 0;
  const task = run?.taskId ? snap.tasks.find((t) => t.id === run.taskId) : null;

  const record = async (minutes: number, msg: string) => {
    if (saving.current || !run) return;
    saving.current = true;
    const taskId = run.taskId;
    setRun(null);
    if (minutes >= 1) {
      const ok = await store.addFocus(taskId, minutes);
      if (ok) setFinished(msg);
      if (ok && typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.([120, 60, 120]);
    }
    saving.current = false;
  };
  useEffect(() => {
    if (run && !run.pausedAt && elapsed >= total) void record(run.minutes, `${run.minutes}분 집중했어요${task ? ` · ${task.name}` : ""}`);
  });
  useEffect(() => {
    if (!finished) return;
    const t = setTimeout(() => setFinished(null), 6000);
    return () => clearTimeout(t);
  }, [finished]);

  const start = (taskId: string | null) => {
    setPicking(false);
    setFinished(null);
    setNow(Date.now());
    setRun({ taskId, startedAt: Date.now(), pausedAt: null, pausedMs: 0, minutes: FOCUS_MIN });
  };
  const pause = () => setRun((r) => (r ? (r.pausedAt ? { ...r, pausedMs: r.pausedMs + Date.now() - r.pausedAt, pausedAt: null } : { ...r, pausedAt: Date.now() }) : r));
  const stopAndSave = () => {
    const m = Math.floor(elapsed / 60_000);
    void record(m, m >= 1 ? `${m}분 집중을 남겼어요` : "");
  };

  const pct = planned > 0 ? done / planned : 0;
  const focusToday = (snap.focus ?? []).filter((f) => f.date === snap.today).reduce((s, f) => s + f.minutes, 0);

  return (
    <section className={`orb-wrap${run ? " running" : ""} look-${look} mood-${mood}`} aria-label={run ? "집중 타이머" : "오늘 진행률"}>
      {run ? (
        <span className="pill ink orb-cta">
          <Icon name="timer" size={15} /> {run.pausedAt ? "잠깐 멈춤" : "집중하는 중"}
        </span>
      ) : (
        <div className="pills small orb-look" role="radiogroup" aria-label="원 모양">
          <button role="radio" aria-checked={look === "water"} className={look === "water" ? "on" : ""} onClick={() => setLook("water")}>
            물
          </button>
          <button role="radio" aria-checked={look === "aura"} className={look === "aura" ? "on" : ""} onClick={() => setLook("aura")}>
            구슬
          </button>
          <button role="radio" aria-checked={look === "dots"} className={look === "dots" ? "on" : ""} onClick={() => setLook("dots")}>
            점
          </button>
        </div>
      )}
      <button
        className="orb"
        onClick={() => (run ? pause() : look !== "water" ? setAsking(true) : setPicking(true))}
        aria-label={run ? (run.pausedAt ? "다시 시작" : "잠깐 멈추기") : look !== "water" ? `오늘 ${Math.round(pct * 100)}%, 눌러서 AI에게 묻기` : `오늘 ${Math.round(pct * 100)}%, 눌러서 집중 시작`}
      >
        {look === "aura" ? (
          <>
            <Aura mood={mood} />
            {mood === "think" && <DotOrb state="searching" dark className="dot-over" />}
          </>
        ) : look === "dots" ? (
          <DotOrb state={dotState} speed={mood === "low" && !peekDot ? 0.6 : 1} />
        ) : <Water level={run ? Math.min(1, elapsed / total) : pct} tone={run ? "deep" : "sage"} />}
        <span className="orb-text">
          {run ? (
            <>
              <span className="orb-k">{task ? task.name : "집중"}</span>
              <span className="digit orb-num">{mmss(total - elapsed)}</span>
              <span className="orb-sub">{run.pausedAt ? "눌러서 다시 시작" : "눌러서 잠깐 멈추기"}</span>
            </>
          ) : (
            <>
              <span className="orb-k">오늘</span>
              <span className="digit orb-num">
                <CountUp value={Math.round(pct * 100)} ms={1100} />
                <small>%</small>
              </span>
              <span className="orb-sub">{planned > 0 ? `${done} / ${planned} 끝냄` : "지금 할 것을 정해 보세요"}{look !== "water" ? " · 눌러서 AI" : ""}</span>
            </>
          )}
        </span>
      </button>
      <div className="dock">
        {run ? (
          <>
            <button className="round" aria-label={run.pausedAt ? "다시 시작" : "잠깐 멈추기"} onClick={pause}>
              <Icon name={run.pausedAt ? "play" : "pause"} size={18} />
            </button>
            <button className="round" aria-label="멈추고 기록하기" onClick={stopAndSave}>
              <Icon name="stop" size={18} />
            </button>
            <button className="round" aria-label="기록 없이 그만두기" onClick={() => setRun(null)}>
              <Icon name="x" size={18} />
            </button>
          </>
        ) : (
          <>
            <button className="pill" onClick={() => setPicking(true)}>
              <Icon name="timer" size={15} /> {FOCUS_MIN}분 집중
            </button>
            <button className="pill ink" onClick={() => setAsking(true)}>
              <span className="aura-dot" aria-hidden="true" /> AI에게 묻기
            </button>
          </>
        )}
      </div>
      {!run && <span className="orb-foot">{finished ?? (focusToday > 0 ? `오늘 집중 ${focusToday}분` : look !== "water" ? "구슬을 누르면 AI가 플래너를 보고 답해요" : "원을 누르면 25분 집중 타이머가 돼요")}</span>}
      {picking && <FocusPicker snap={snap} onPick={start} onClose={() => setPicking(false)} />}
      {!run && look === "aura" && (
        <button className="btn ghost small aura-gallery-toggle" onClick={() => (setGallery(!gallery), setPeek(null))} aria-expanded={gallery}>
          {gallery ? "구슬 여섯 가지 닫기" : "구슬 여섯 가지 보기"}
        </button>
      )}
      {!run && look === "aura" && gallery && (
        <div className="aura-gallery" role="radiogroup" aria-label="구슬 미리 보기">
          {MOODS.map((m) => (
            <button key={m.id} role="radio" aria-checked={mood === m.id} className={`aura-pick${mood === m.id ? " on" : ""}`} onClick={() => setPeek(peek === m.id ? null : m.id)}>
              <Aura mood={m.id} small />
              <span>{m.label}</span>
            </button>
          ))}
          <p className="muted small">누르면 큰 구슬로 잠깐 바꿔 봐요. 평소엔 상황에 따라 저절로 바뀌어요.</p>
        </div>
      )}
      {!run && look === "dots" && (
        <button className="btn ghost small aura-gallery-toggle" onClick={() => (setGallery(!gallery), setPeekDot(null))} aria-expanded={gallery}>
          {gallery ? "점 구슬 아홉 가지 닫기" : "점 구슬 아홉 가지 보기"}
        </button>
      )}
      {!run && look === "dots" && gallery && (
        <div className="aura-gallery" role="radiogroup" aria-label="점 구슬 미리 보기">
          {DOT_STATES.map((d) => (
            <button key={d.id} role="radio" aria-checked={dotState === d.id} className={`aura-pick${dotState === d.id ? " on" : ""}`} onClick={() => setPeekDot(peekDot === d.id ? null : d.id)}>
              <ThinkingOrb state={d.id} size={64} aria-label={d.label} />
              <span>{d.label}</span>
            </button>
          ))}
          <p className="muted small">누르면 큰 구슬로 잠깐 바꿔 봐요. 점 구슬: thinking-orbs (MIT, Jakub Antalik)</p>
        </div>
      )}
      {asking && <AskSheet store={store} mood={mood} dots={look === "dots"} onBusy={setThinking} onClose={() => (setAsking(false), setThinking(false))} />}
    </section>
  );
}

function FocusPicker({ snap, onPick, onClose }: { snap: Snapshot; onPick: (id: string | null) => void; onClose: () => void }) {
  const open = snap.tasks.filter((t) => isOpen(t) && !snap.folders.find((f) => f.id === t.folderId)?.habits);
  const rank = (t: Task) => (t.now ? 0 : t.deadline ? 1 : 2);
  const list = [...open].sort((a, b) => rank(a) - rank(b) || (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999")).slice(0, 8);
  return (
    <Sheet title="무엇에 집중할까요?" onClose={onClose}>
      <div className="pick-list">
        {list.map((t) => (
          <button key={t.id} className="pick" onClick={() => onPick(t.id)}>
            <span className="grow">{t.name || "(이름 없음)"}</span>
            {t.now && <span className="tag green">지금</span>}
            {t.deadline && <span className="tag">{+t.deadline.slice(5, 7)}/{+t.deadline.slice(8)}</span>}
          </button>
        ))}
        <button className="pick quietpick" onClick={() => onPick(null)}>
          할 일 없이 집중만
        </button>
      </div>
      <p className="muted" style={{ fontSize: 12, margin: "10px 0 0" }}>
        {FOCUS_MIN}분이 지나면 그 할 일에 집중 기록이 남아요. 중간에 멈추면 한 만큼만 남길 수 있어요.
      </p>
    </Sheet>
  );
}

export const motionOK = () => !reduced();

const QUICK: { mode: "today" | "week" | "split"; label: string }[] = [
  { mode: "today", label: "오늘 뭐부터 할까?" },
  { mode: "week", label: "이번 주 돌아보기" },
  { mode: "split", label: "큰 할 일 쪼개기" },
];

/** AI에게 묻기: 빠른 질문 셋 또는 직접 적기. 답은 읽기만 하고 아무것도 바꾸지 않아요. */
function AskSheet({ store, mood, dots, onBusy, onClose }: { store: Store; mood: Mood; dots: boolean; onBusy: (b: boolean) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<"today" | "week" | "split" | "free">("free");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<{ text: string; error: boolean } | null>(null);
  const go = async (m: typeof mode, question = q) => {
    if (busy) return;
    if ((m === "split" || m === "free") && !question.trim()) {
      setMode(m);
      setAnswer({ text: m === "split" ? "쪼갤 할 일을 아래에 적고 보내 주세요." : "물어볼 내용을 적어 주세요.", error: false });
      return;
    }
    setMode(m);
    setBusy(true);
    onBusy(true);
    setAnswer(null);
    const r = await store.askAi(m, question.trim());
    setBusy(false);
    onBusy(false);
    setAnswer(r.ok ? { text: r.answer, error: false } : { text: r.error, error: true });
  };
  return (
    <Sheet title="AI에게 묻기" onClose={onClose}>
      <div className="ask-head">
        {busy || dots ? <ThinkingOrb state={busy ? "searching" : "breathing"} size={32} className="ask-dot" /> : <Aura mood={mood} small />}
        <p className="muted">{busy ? "플래너를 읽고 생각하는 중이에요…" : "할 일·습관·지난 7일을 보고 짧게 답해요. 아무것도 바꾸지 않아요."}</p>
      </div>
      <div className="chips" style={{ marginBottom: 12 }}>
        {QUICK.map((x) => (
          <button key={x.mode} className={`chip${mode === x.mode ? " on" : ""}`} disabled={busy} onClick={() => go(x.mode)}>
            {x.label}
          </button>
        ))}
      </div>
      <div className="ask-input">
        <input type="text" value={q} maxLength={500} placeholder={mode === "split" ? "예: 포트폴리오 사이트 만들기" : "직접 물어보기"} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go(mode === "split" ? "split" : "free")} aria-label="AI에게 물어볼 내용" />
        <button className="round" aria-label="보내기" disabled={busy} onClick={() => go(mode === "split" ? "split" : "free")}>
          <Icon name="out" size={16} />
        </button>
      </div>
      {answer && <div className={`ask-answer${answer.error ? " bad" : ""}`}>{answer.text}</div>}
    </Sheet>
  );
}
