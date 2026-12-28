// 홈 가운데 큰 원: 평소엔 오늘 진행률만큼 물이 차오르고, 누르면 25분 집중 타이머가 돼요.
// 타이머는 폰에 저장해 두어서 앱을 닫았다 열어도 이어져요. 끝나면 고른 할 일에 집중 기록을 남겨요.
import { useEffect, useMemo, useRef, useState } from "react";
import { isOpen } from "../../shared/analytics";
import type { Snapshot, Task } from "../../shared/types";
import type { Store } from "./store";
import { store as ls } from "./storage";
import { CountUp, Icon, Sheet } from "./ui";

export const FOCUS_MIN = 25;
const KEY = "hangeoreum:focus";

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
    <section className={`orb-wrap${run ? " running" : ""}`} aria-label={run ? "집중 타이머" : "오늘 진행률"}>
      <button className="pill ink orb-cta" onClick={() => (run ? undefined : setPicking(true))} disabled={!!run} aria-hidden={!!run}>
        <Icon name="timer" size={15} /> {run ? (run.pausedAt ? "잠깐 멈춤" : "집중하는 중") : `${FOCUS_MIN}분 집중`}
      </button>
      <button className="orb" onClick={() => (run ? pause() : setPicking(true))} aria-label={run ? (run.pausedAt ? "다시 시작" : "잠깐 멈추기") : `오늘 ${Math.round(pct * 100)}%, 눌러서 집중 시작`}>
        <Water level={run ? Math.min(1, elapsed / total) : pct} tone={run ? "deep" : "sage"} />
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
              <span className="orb-sub">{planned > 0 ? `${done} / ${planned} 끝냄` : "지금 할 것을 정해 보세요"}</span>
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
          <span className="orb-foot">
            {finished ?? (focusToday > 0 ? `오늘 집중 ${focusToday}분` : "원을 누르면 25분 집중 타이머가 돼요")}
          </span>
        )}
      </div>
      {picking && <FocusPicker snap={snap} onPick={start} onClose={() => setPicking(false)} />}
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
