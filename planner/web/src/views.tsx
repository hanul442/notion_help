// 프로젝트 세 겹: ① 고리(가운데 전체 진행률, 둘레에 분야와 할 일 네모가 천천히 돌아요)
// ② 노드 연결(분야 → 폴더 → 하위 폴더가 흐르는 선으로 이어져요, 카드에 손대면 작은 창)
// ③ 타임라인(폴더를 시작~마감 막대로, 위쪽 시간줄에 마감 점과 오늘 표시)
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { computeProgress, isCancelled, stateOf } from "../../shared/analytics";
import { addDays, dayNumber } from "../../shared/dates";
import type { Area, Folder, Snapshot, State, Task } from "../../shared/types";
import { fmtDay, Icon } from "./ui";

type Prog = ReturnType<typeof computeProgress>[number];
/** 상자 너비를 재요 (폰에서 잘리지 않게 크기를 맞추려고). 서버 그리기에선 넓다고 봐요. */
function useWidth<T extends HTMLElement>(fallback = 900) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver !== "function") return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export const STATE_COLOR: Record<State, string> = {
  완료: "var(--accent)",
  "진행 중": "var(--amber)",
  막힘: "var(--red)",
  "할 일": "var(--muted)",
  보관함: "var(--faint)",
  취소: "var(--faint)",
};

/** 폴더 위로 올라가며 분야를 찾아요 (하위 폴더는 분야가 비어 있을 수 있어요) */
export function areaOfFolder(folders: Folder[], id: string | null): string | null {
  const seen = new Set<string>();
  let f = folders.find((x) => x.id === id);
  while (f && !seen.has(f.id)) {
    if (f.areaId) return f.areaId;
    seen.add(f.id);
    f = folders.find((x) => x.id === f!.parentId);
  }
  return null;
}

function projectTasks(snap: Snapshot) {
  const habit = new Set(snap.folders.filter((f) => f.habits).map((f) => f.id));
  return snap.tasks.filter((t) => !isCancelled(t) && !habit.has(t.folderId ?? "") && stateOf(t) !== "보관함");
}

// ── ① 고리 ──────────────────────────────────────────
export function RingView({ snap, onArea }: { snap: Snapshot; onArea: (areaId: string) => void }) {
  const tasks = projectTasks(snap);
  const groups = useMemo(() => {
    const by = new Map<string, Task[]>();
    for (const t of tasks) {
      const a = t.areaId ?? areaOfFolder(snap.folders, t.folderId);
      if (!a) continue;
      by.set(a, [...(by.get(a) ?? []), t]);
    }
    return snap.areas
      .map((a) => ({ area: a, tasks: (by.get(a.id) ?? []).sort((x, y) => stateOf(x).localeCompare(stateOf(y))) }))
      .filter((g) => g.tasks.length > 0);
  }, [snap]);
  const all = groups.flatMap((g) => g.tasks);
  const done = all.filter((t) => stateOf(t) === "완료").length;
  const pct = all.length ? Math.round((done / all.length) * 100) : 0;

  // 천천히 돌아요 (2분에 한 바퀴). 화면이 안 보이거나 움직임 줄이기면 멈춰요.
  const [boxRef, boxW] = useWidth<HTMLDivElement>();
  const [spin, setSpin] = useState(0);
  const [hold, setHold] = useState(false);
  useEffect(() => {
    if (reduced() || typeof requestAnimationFrame !== "function" || hold) return;
    let raf = 0;
    let last = performance.now();
    const tick = (t: number) => {
      const dt = t - last;
      if (dt > 33) {
        last = t;
        if (!document.hidden) setSpin((s) => (s + (dt / 120_000) * Math.PI * 2) % (Math.PI * 2));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [hold]);

  // 좁은 화면(폴드 바깥·폰)에선 그림 폭을 줄여서 이름표 글자가 작아지지 않게 해요.
  const small = boxW < 420;
  const W = small ? 320 : 400, H = 300, cx = W / 2, cy = 158, rx = small ? 134 : 168, ry = small ? 64 : 70;
  // 분야마다 할 일 수에 비례한 각도 (적어도 18°)
  const minShare = (18 / 360) * all.length;
  const weights = groups.map((g) => Math.max(g.tasks.length, minShare));
  const totalW = weights.reduce((s, w) => s + w, 0) || 1;
  let acc = 0;
  const segs = groups.map((g, i) => {
    const a0 = (acc / totalW) * Math.PI * 2;
    acc += weights[i];
    const a1 = (acc / totalW) * Math.PI * 2;
    return { ...g, a0, a1 };
  });
  const pos = (a: number, k = 1) => ({ x: cx + rx * k * Math.cos(a), y: cy + ry * k * Math.sin(a), depth: Math.sin(a) });

  const squares = segs.flatMap((s) => {
    const n = s.tasks.length;
    const gap = 0.06;
    const span = Math.max(0.0001, s.a1 - s.a0 - gap);
    const perRow = Math.max(1, Math.ceil(n / 2));
    return s.tasks.map((t, i) => {
      const row = i % 2;
      const k = Math.floor(i / 2);
      const a = s.a0 + gap / 2 + (span * (k + 0.5)) / perRow + spin;
      return { t, ...pos(a, row ? 0.9 : 1.0), i };
    });
  });
  const back = squares.filter((q) => q.depth < 0);
  const front = squares.filter((q) => q.depth >= 0);
  const sq = (q: (typeof squares)[number]) => {
    const s = 4.5 + 3 * ((q.depth + 1) / 2);
    return (
      <rect
        key={q.t.id}
        className="cube"
        x={q.x - s / 2}
        y={q.y - s / 2}
        width={s}
        height={s}
        rx={1.2}
        fill={STATE_COLOR[stateOf(q.t)]}
        opacity={0.35 + 0.65 * ((q.depth + 1) / 2)}
        style={{ animationDelay: `${Math.min(q.i, 30) * 18}ms` }}
      />
    );
  };

  return (
    <div className="ringview" ref={boxRef} onPointerEnter={() => setHold(false)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="ring-svg" role="img" aria-label={`전체 진행률 ${pct}%, 분야 ${groups.length}개, 할 일 ${all.length}개`}>
        <defs>
          <radialGradient id="globe" cx="0.38" cy="0.32" r="0.75">
            <stop offset="0" stopColor="var(--globe-hi)" />
            <stop offset="1" stopColor="var(--globe-lo)" />
          </radialGradient>
          <pattern id="globe-dots" width="7" height="7" patternUnits="userSpaceOnUse">
            <circle cx="3.5" cy="3.5" r="0.9" fill="var(--globe-dot)" />
          </pattern>
          <clipPath id="globe-clip">
            <circle cx={cx} cy={cy} r="58" />
          </clipPath>
        </defs>
        <ellipse cx={cx} cy={cy} rx={rx + 14} ry={ry + 8} className="orbit soft" />
        <ellipse cx={cx} cy={cy} rx={rx * 0.95} ry={ry * 0.95} className="orbit" />
        {back.map(sq)}
        <circle cx={cx} cy={cy} r="58" fill="url(#globe)" className="globe" />
        <g clipPath="url(#globe-clip)">
          <rect className="globe-spin" x={cx - 120} y={cy - 60} width="240" height="120" fill="url(#globe-dots)" />
        </g>
        <circle cx={cx} cy={cy} r="58" className="globe-rim" />
        {front.map(sq)}
        {segs.map((s) => {
          const mid = (s.a0 + s.a1) / 2 + spin;
          const p0 = pos(mid, 1.12);
          const ap = s.tasks.length ? Math.round((s.tasks.filter((t) => stateOf(t) === "완료").length / s.tasks.length) * 100) : 0;
          const label = `${s.area.name} ${ap}%`;
          const w = [...label].reduce((n, ch) => n + (/[\u3131-\uD79D]/.test(ch) ? 11.5 : 6.6), 0) + 18;
          // 이름표가 그림 밖으로 나가 잘리지 않게 안쪽으로 붙여요.
          const p = { ...p0, x: Math.min(W - w / 2 - 4, Math.max(w / 2 + 4, p0.x)), y: Math.min(H - 12, Math.max(104, p0.y)) };
          return (
            <g
              key={s.area.id}
              className="ring-label"
              transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`}
              opacity={0.55 + 0.45 * ((p.depth + 1) / 2)}
              role="button"
              tabIndex={0}
              aria-label={`${s.area.name} 분야 연결 보기`}
              onClick={() => onArea(s.area.id)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onArea(s.area.id)}
              onPointerEnter={() => setHold(true)}
              onPointerLeave={() => setHold(false)}
            >
              <rect x={-w / 2} y={-10} width={w} height={20} rx={10} />
              <text textAnchor="middle" y={4}>
                {label}
              </text>
            </g>
          );
        })}
        <text x={cx} y={46} textAnchor="middle" className="ring-k">
          전체 진행률
        </text>
        <text x={cx} y={84} textAnchor="middle" className="ring-num digit">
          {pct}
          <tspan className="ring-unit">%</tspan>
        </text>
      </svg>
      <div className="legend center">
        {(["완료", "진행 중", "막힘", "할 일"] as State[]).map((s) => (
          <span key={s}>
            <i style={{ background: STATE_COLOR[s] }} />
            {s}
          </span>
        ))}
      </div>
      <div className="area-pills">
        {segs.map((s) => (
          <button key={s.area.id} className="pill" onClick={() => onArea(s.area.id)}>
            {s.area.name} <b className="digit">{s.tasks.length}</b>
          </button>
        ))}
      </div>
    </div>
  );
}

// ── ② 노드 연결 ─────────────────────────────────────
interface Node {
  id: string;
  folder: Folder | null; // null = 분야 중심
  depth: number;
  y: number;
  parent: string | null;
}

export function NodeView({ snap, areaId, setArea, onOpen }: { snap: Snapshot; areaId: string | null; setArea: (id: string) => void; onOpen: (folderId: string) => void }) {
  const progress = useMemo(() => new Map(computeProgress(snap.folders, snap.tasks, snap.today).map((p) => [p.folderId, p])), [snap]);
  const areas = snap.areas.filter((a) => snap.folders.some((f) => !f.habits && areaOfFolder(snap.folders, f.id) === a.id));
  const area: Area | undefined = areas.find((a) => a.id === areaId) ?? areas[0];
  const [peek, setPeek] = useState<string | null>(null);
  const [boxRef, boxW] = useWidth<HTMLDivElement>();
  const narrow = boxW < 640; // 폰: 위에서 아래로 내려가는 나무, 옆으로 밀리지 않아요
  useEffect(() => setPeek(null), [area?.id]);

  if (!area) return <div className="card empty">폴더가 있는 분야가 아직 없어요.</div>;

  // 나무 모양으로 자리 잡기: 잎마다 한 줄, 부모는 자식들 가운데.
  const nodes: Node[] = [];
  const kids = (pid: string | null, depth: number) =>
    snap.folders
      .filter((f) => !f.habits && (depth === 1 ? !f.parentId && areaOfFolder(snap.folders, f.id) === area.id : f.parentId === pid))
      .sort((a, b) => (a.end ?? "9999").localeCompare(b.end ?? "9999") || a.name.localeCompare(b.name, "ko"));
  let row = 0;
  const pre: string[] = []; // 위에서 아래로 읽는 순서 (폰 배치용)
  const place = (f: Folder | null, depth: number, parent: string | null, seen: Set<string>): number => {
    const id = f?.id ?? `area:${area.id}`;
    if (f) pre.push(f.id);
    const children = depth >= 4 || (f && seen.has(f.id)) ? [] : kids(f?.id ?? null, depth + 1);
    const next = new Set(seen);
    if (f) next.add(f.id);
    const ys = children.map((c) => place(c, depth + 1, id, next));
    const y = ys.length ? (ys[0] + ys[ys.length - 1]) / 2 : row++;
    nodes.push({ id, folder: f, depth, y, parent });
    return y;
  };
  place(null, 0, null, new Set());

  const maxDepth = Math.max(...nodes.map((n) => n.depth));
  const PAD = narrow ? 12 : 16, CH = narrow ? 92 : 96;
  // 넓을 때: 왼쪽 → 오른쪽. 좁을 때: 분야를 맨 위에 두고, 폴더를 한 줄씩 들여 써서 아래로.
  const rowOf = new Map(pre.map((id, i) => [id, i]));
  const IND = 28, LEFT = 50; // 폰: 분야 원에서 내려오는 줄 오른쪽에 카드를 둬요
  const CW = narrow ? Math.max(170, boxW - 8 - PAD * 2 - LEFT - (maxDepth - 1) * IND) : 172;
  const COL = 210, ROW = narrow ? 106 : 116;
  const width = narrow ? boxW - 8 : PAD * 2 + maxDepth * COL + CW;
  const height = narrow ? PAD * 2 + 64 + 18 + (rowOf.size) * ROW : Math.max(PAD * 2 + row * ROW - (ROW - CH), 160);
  const at = (n: Node) =>
    narrow
      ? n.folder
        ? { x: PAD + LEFT + (n.depth - 1) * IND, y: PAD + 64 + 18 + (rowOf.get(n.id) ?? 0) * ROW }
        : { x: PAD, y: PAD - (CH / 2 - 32) }
      : { x: PAD + n.depth * COL, y: PAD + n.y * ROW };
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const peekNode = peek ? byId.get(peek) : null;

  return (
    <div className="nodeview">
      <div className="pills scroll" role="tablist" aria-label="분야">
        {areas.map((a) => (
          <button key={a.id} role="tab" aria-selected={a.id === area.id} className={a.id === area.id ? "on" : ""} onClick={() => setArea(a.id)}>
            {a.name}
          </button>
        ))}
      </div>
      <p className="hint">카드를 누르면 작은 창이 떠요. 열기를 누르면 폴더 안으로 들어가요.</p>
      <div className="canvas" ref={boxRef} onClick={() => setPeek(null)}>
        <div className="canvas-inner" style={{ width, height }} key={area.id}>
          <svg className="links" width={width} height={height} aria-hidden="true">
            {nodes
              .filter((n) => n.parent)
              .map((n) => {
                const p = at(byId.get(n.parent!)!);
                const c = at(n);
                const isHub = byId.get(n.parent!)!.folder === null;
                let x1: number, y1: number, x2: number, y2: number, d: string;
                if (narrow) {
                  // 부모 왼쪽 아래에서 내려와 자식 왼쪽으로 휘어 들어가요.
                  x1 = isHub ? p.x + 32 : p.x + 14;
                  y1 = isHub ? p.y + CH / 2 + 32 : p.y + CH;
                  x2 = c.x;
                  y2 = c.y + CH / 2;
                  const lx = Math.min(x1, x2 - 8);
                  d = `M${x1} ${y1} L${x1} ${y2 - 14} Q${x1} ${y2} ${Math.max(lx + 14, x1 + 0.1)} ${y2} L${x2} ${y2}`;
                  if (x2 - x1 < 14) d = `M${x1} ${y1} L${x1} ${y2 - 8} Q${x1} ${y2} ${x2} ${y2}`;
                } else {
                  x1 = p.x + (isHub ? 64 : CW);
                  y1 = p.y + CH / 2;
                  x2 = c.x;
                  y2 = c.y + CH / 2;
                  const mx = (x1 + x2) / 2;
                  d = `M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`;
                }
                return (
                  <g key={n.id} style={{ "--d": `${n.depth * 120}ms` } as CSSProperties}>
                    <path className="link-base" d={d} />
                    <path className="link-flow" d={d} />
                    <circle className="link-dot" cx={x2} cy={y2} r="3" />
                    <circle className="link-dot" cx={x1} cy={y1} r="3" />
                  </g>
                );
              })}
          </svg>
          {nodes.map((n) => {
            const { x, y } = at(n);
            if (!n.folder) {
              return (
                <div key={n.id} className="hub" style={{ left: x, top: narrow ? PAD : y + CH / 2 - 32 }}>
                  <span>{area.name}</span>
                </div>
              );
            }
            const p = progress.get(n.folder.id) as Prog | undefined;
            const pv = p?.pct ?? null;
            return (
              <button
                key={n.id}
                className={`node${peek === n.id ? " on" : ""}${pv === 1 ? " done" : ""}`}
                style={{ left: x, top: y, width: CW, height: CH, animationDelay: `${n.depth * 110 + n.y * 30}ms` }}
                onClick={(e) => {
                  e.stopPropagation();
                  setPeek(peek === n.id ? null : n.id);
                }}
                onPointerEnter={(e) => e.pointerType === "mouse" && setPeek(n.id)}
                onDoubleClick={() => onOpen(n.folder!.id)}
                aria-expanded={peek === n.id}
              >
                <span className="node-top">
                  <Pie v={pv ?? 0} late={!!p?.late} />
                  <span className="node-name">{n.folder.name}</span>
                </span>
                <span className="node-meta">
                  할 일 {p ? p.total - p.done : 0}
                  {n.folder.end ? ` · ${fmtDay(n.folder.end)}` : ""}
                </span>
                <span className="node-foot">
                  <span className="node-bar">
                    <i style={{ width: `${(pv ?? 0) * 100}%` }} />
                  </span>
                  <span className="digit node-pct">{pv === null ? "–" : Math.round(pv * 100)}</span>
                </span>
              </button>
            );
          })}
          {peekNode?.folder && !narrow && <Peek snap={snap} folder={peekNode.folder} p={progress.get(peekNode.folder.id)} style={{ left: at(peekNode).x + CW + 10, top: at(peekNode).y - 4 }} onOpen={() => onOpen(peekNode.folder!.id)} wide={at(peekNode).x + CW + 230 > width} />}
        </div>
      </div>
      {/* 폰에선 작은 창을 화면 아래에 띄워요 (카드 위를 가리거나 잘리지 않게). */}
      {peekNode?.folder && narrow && <Peek snap={snap} folder={peekNode.folder} p={progress.get(peekNode.folder.id)} style={{}} docked onOpen={() => onOpen(peekNode.folder!.id)} wide={false} />}
    </div>
  );
}

function Pie({ v, late }: { v: number; late: boolean }) {
  const r = 9, c = 2 * Math.PI * r;
  return (
    <svg className="pie" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r={r} className="pie-bg" />
      <circle cx="12" cy="12" r={r} className="pie-fg" strokeDasharray={`${c * v} ${c}`} transform="rotate(-90 12 12)" style={late ? { stroke: "var(--red)" } : undefined} />
    </svg>
  );
}

function Peek({ snap, folder, p, style, onOpen, wide, docked }: { snap: Snapshot; folder: Folder; p?: Prog; style: CSSProperties; onOpen: () => void; wide: boolean; docked?: boolean }) {
  const next = p?.nextUp ? snap.tasks.find((t) => t.id === p.nextUp) : null;
  const pos: CSSProperties = docked ? {} : wide ? { left: (style.left as number) - 172 - 10 - 230, top: style.top } : style;
  return (
    <div className={`peek${docked ? " docked" : ""}`} style={pos} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`${folder.name} 요약`}>
      <div className="peek-name">{folder.name}</div>
      <dl>
        <dt>진행률</dt>
        <dd className="digit">{p?.pct == null ? "–" : `${Math.round(p.pct * 100)}%`}</dd>
        <dt>남은 할 일</dt>
        <dd>{p ? p.total - p.done : 0}개</dd>
        {folder.end && (
          <>
            <dt>마감</dt>
            <dd>{fmtDay(folder.end)}</dd>
          </>
        )}
        {p?.behind && p.planned !== null && (
          <>
            <dt>계획보다</dt>
            <dd className="warn">{Math.round((p.planned - (p.pct ?? 0)) * 100)}% 늦음</dd>
          </>
        )}
      </dl>
      {next && <div className="peek-next">다음: {next.name}</div>}
      <button className="pill ink" onClick={onOpen}>
        열기 <Icon name="out" size={13} />
      </button>
    </div>
  );
}

// ── ③ 타임라인 ──────────────────────────────────────
export function TimelineView({ snap, onOpen }: { snap: Snapshot; onOpen: (folderId: string) => void }) {
  const progress = useMemo(() => new Map(computeProgress(snap.folders, snap.tasks, snap.today).map((p) => [p.folderId, p])), [snap]);
  const dated = snap.folders.filter((f) => !f.habits && (f.start || f.end)).sort((a, b) => (a.end ?? a.start ?? "").localeCompare(b.end ?? b.start ?? ""));
  const undated = snap.folders.filter((f) => !f.habits && !f.start && !f.end && !f.parentId && (progress.get(f.id)?.total ?? 0) > 0);
  const scroller = useRef<HTMLDivElement>(null);
  const [boxRef, boxW] = useWidth<HTMLDivElement>();

  const today = snap.today;
  const first = [today, ...dated.map((f) => f.start ?? f.end!)].sort()[0];
  const last = [today, ...dated.map((f) => f.end ?? f.start!)].sort().reverse()[0];
  const from = addDays(first, -7);
  const to = addDays(last, 14);
  const days = Math.max(1, dayNumber(to) - dayNumber(from));
  // 되도록 한 화면에 다 들어오게 맞추고, 너무 빽빽해지면(하루 4px 아래) 옆으로 밀어 봐요.
  const DAY = Math.min(14, Math.max(4, (boxW - 32) / days));
  const width = Math.max(boxW - 32, days * DAY);
  const xOf = (d: string) => (dayNumber(d) - dayNumber(from)) * DAY;
  const months: { x: number; label: string }[] = [];
  for (let d = from.slice(0, 8) + "01"; d <= to; ) {
    if (d >= from) months.push({ x: xOf(d), label: `${+d.slice(5, 7)}월` });
    const m = +d.slice(5, 7);
    d = m === 12 ? `${+d.slice(0, 4) + 1}-01-01` : `${d.slice(0, 4)}-${String(m + 1).padStart(2, "0")}-01`;
  }

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = Math.max(0, xOf(today) - el.clientWidth / 3);
  }, [today]);

  const areaName = (f: Folder) => snap.areas.find((a) => a.id === areaOfFolder(snap.folders, f.id))?.name ?? "";

  return (
    <div className="timeline" ref={boxRef}>
      <div className="tl-scroll" ref={scroller}>
        <div className="tl-inner" style={{ width }}>
          <div className="tl-axis">
            <span className="tl-line" style={{ "--today": `${xOf(today)}px` } as CSSProperties} />
            {months.map((m) => (
              <span key={m.x} className="tl-month" style={{ left: m.x }}>
                {m.label}
              </span>
            ))}
            {dated
              .filter((f) => f.end)
              .map((f, i) => (
                <span key={f.id} className={`tl-node${f.end! < today ? " past" : ""}`} style={{ left: xOf(f.end!), animationDelay: `${i * 60}ms` }} title={`${f.name} 마감 ${fmtDay(f.end!)}`} />
              ))}
            <span className="tl-today" style={{ left: xOf(today) }}>
              오늘
            </span>
          </div>
          <div className="tl-lanes">
            <span className="tl-now" style={{ left: xOf(today) }} />
            {dated.map((f, i) => {
              const p = progress.get(f.id);
              const s = f.start ?? addDays(f.end!, -7);
              const e = f.end ?? addDays(f.start!, 14);
              const x = xOf(s);
              const w = Math.max(xOf(e) - x, 16);
              const pv = p?.pct ?? 0;
              return (
                <button key={f.id} className={`tl-row${p?.late ? " late" : ""}${pv === 1 ? " done" : ""}`} onClick={() => onOpen(f.id)} style={{ animationDelay: `${i * 60}ms` }}>
                  {/* 이름은 화면 왼쪽에 붙어 따라와서 옆으로 밀어도 잘리지 않아요. */}
                  <span className="tl-label">
                    <span className="tl-name">
                      {f.parentId ? "└ " : ""}
                      {f.name}
                    </span>
                    <span className="tl-meta">
                      {areaName(f)} · <b className="digit">{Math.round(pv * 100)}</b>%{f.end ? ` · ${fmtDay(f.end)}` : ""}
                    </span>
                  </span>
                  <span className="tl-track">
                    <span className="tl-bar" style={{ left: x, width: w }}>
                      <i style={{ width: `${pv * 100}%` }} />
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      {dated.length === 0 && <div className="empty">시작일이나 마감이 있는 폴더가 아직 없어요. 관리 → 분야·폴더에서 날짜를 넣을 수 있어요.</div>}
      {undated.length > 0 && (
        <div className="tl-undated">
          <span className="muted">날짜 없는 폴더</span>
          {undated.map((f) => (
            <button key={f.id} className="pill" onClick={() => onOpen(f.id)}>
              {f.name} <b className="digit">{Math.round((progress.get(f.id)?.pct ?? 0) * 100)}</b>%
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

