// 그래프 부품. 외부 라이브러리 없이 SVG로 그려요.
import { useId, type ReactNode } from "react";

const r1 = (n: number) => Math.round(n * 10) / 10;

/** 점들을 부드러운 곡선으로 이어요 (단조 3차 곡선: 값이 넘치거나 출렁이지 않아요). */
export function smoothPath(pts: { x: number; y: number }[]): string {
  const n = pts.length;
  if (n === 0) return "";
  if (n < 3) return pts.map((p, i) => `${i ? "L" : "M"}${r1(p.x)},${r1(p.y)}`).join("");
  const d: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1].y - pts[i].y) / (pts[i + 1].x - pts[i].x || 1));
  m.push(d[0]);
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  m.push(d[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i], b = m[i + 1] / d[i], h = a * a + b * b;
    if (h > 9) {
      const t = 3 / Math.sqrt(h);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  let out = `M${r1(pts[0].x)},${r1(pts[0].y)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = (pts[i + 1].x - pts[i].x) / 3;
    out += `C${r1(pts[i].x + h)},${r1(pts[i].y + m[i] * h)} ${r1(pts[i + 1].x - h)},${r1(pts[i + 1].y - m[i + 1] * h)} ${r1(pts[i + 1].x)},${r1(pts[i + 1].y)}`;
  }
  return out;
}

export function Donut({ value, max, label, color = "var(--green)", sub }: { value: number; max: number; label: string; color?: string; sub?: ReactNode }) {
  const r = 34;
    const frac = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <div>
      <svg viewBox="0 0 84 84" width="100%" style={{ maxWidth: 108 }} role="img" aria-label={`${label} ${value}`}>
        <circle cx="42" cy="42" r={r} fill="none" stroke="var(--line)" strokeWidth="6" />
        <circle className="ring" cx="42" cy="42" r={r} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round" pathLength={100} strokeDasharray={`${frac * 100} 100`} transform="rotate(-90 42 42)" />
        <text x="42" y="49" textAnchor="middle" style={{ fill: "var(--text)", fontSize: 22, fontWeight: 600 }}>
          {value}
        </text>
      </svg>
      <div style={{ fontSize: 12, color: "var(--muted)" }}>{label}</div>
      {sub && <div style={{ fontSize: 11, color: "var(--faint)" }}>{sub}</div>}
    </div>
  );
}

export interface Series {
  label: string;
  color: string;
  values: (number | null)[];
  dashed?: boolean;
}

/** 여러 줄 선 그래프 */
export function Lines({ series, labels, height = 120, max: fixedMax, unit = "" }: { series: Series[]; labels: string[]; height?: number; max?: number; unit?: string }) {
  const W = 320;
  const H = height;
  const pad = { l: 26, r: 6, t: 8, b: 18 };
  const n = labels.length;
  const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const max = fixedMax ?? Math.max(1, ...all);
  const x = (i: number) => pad.l + (n <= 1 ? 0 : (i / (n - 1)) * (W - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  const ticks = [0, max / 2, max];
  const every = Math.max(1, Math.ceil(n / 6));
  return (
    <div>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={series.map((s) => s.label).join(", ")}>
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--line)" />
            <text x={pad.l - 4} y={y(t) + 3} textAnchor="end">
              {Math.round(t)}
              {unit}
            </text>
          </g>
        ))}
        {labels.map((l, i) =>
          i % every === 0 || i === n - 1 ? (
            <text key={i} x={x(i)} y={H - 4} textAnchor="middle">
              {l}
            </text>
          ) : null,
        )}
        {series.map((s) => {
          const pts = s.values.map((v, i) => (v === null ? null : { x: x(i), y: y(v) })).filter((p): p is { x: number; y: number } => !!p);
          if (!pts.length) return null;
          // 점선이 아닌 선은 왼쪽부터 그려지며 나타나요.
          return <path key={s.label} className={s.dashed ? undefined : "draw"} pathLength={s.dashed ? undefined : 1} fill="none" stroke={s.color} strokeWidth="2" strokeDasharray={s.dashed ? "4 4" : undefined} strokeLinejoin="round" strokeLinecap="round" d={smoothPath(pts)} />;
        })}
      </svg>
      {series.length > 1 && (
        <div className="legend">
          {series.map((s) => (
            <span key={s.label}>
              <i style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** 막대 (하나 또는 쌓기) */
export function Bars({
  labels,
  stacks,
  height = 110,
  highlight,
  unit = "",
  max: fixedMax,
}: {
  labels: string[];
  stacks: { label: string; color: string; values: number[] }[];
  height?: number;
  highlight?: number;
  unit?: string;
  max?: number;
}) {
  const W = 320;
  const H = height;
  const pad = { l: 24, r: 4, t: 14, b: 18 };
  const n = labels.length;
  const totals = labels.map((_, i) => stacks.reduce((s, st) => s + (st.values[i] ?? 0), 0));
  const max = fixedMax ?? Math.max(1, ...totals);
  const bw = (W - pad.l - pad.r) / n;
  const h = (v: number) => (v / max) * (H - pad.t - pad.b);
  // 막대가 많으면 아래 이름은 건너뛰며, 위 숫자는 막대가 넓을 때만 (글자끼리 겹치지 않게)
  const every = Math.max(1, Math.ceil(n / 8));
  const showTotals = bw >= 18;
  return (
    <div>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={labels.map((l, i) => `${l} ${Math.round(totals[i])}${unit}`).join(", ")}>
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke="var(--line)" />
        <text x={pad.l - 4} y={pad.t + 3} textAnchor="end">
          {Math.round(max)}
          {unit}
        </text>
        {labels.map((l, i) => {
          let acc = 0;
          const cx = pad.l + bw * i + bw * 0.18;
          const w = bw * 0.64;
          return (
            <g key={i} opacity={highlight === undefined || highlight === i ? 1 : 0.55}>
              {stacks.map((st) => {
                const v = st.values[i] ?? 0;
                const hh = h(v);
                const yy = H - pad.b - acc - hh;
                acc += hh;
                return v > 0 ? <rect key={st.label} className="grow" style={{ animationDelay: `${i * 35}ms` }} x={r1(cx)} y={r1(yy)} width={r1(w)} height={r1(Math.max(hh, 1))} rx="2" fill={st.color} /> : null;
              })}
              {totals[i] > 0 && (showTotals || highlight === i) && (
                <text x={cx + w / 2} y={H - pad.b - acc - 3} textAnchor="middle" style={{ fill: "var(--text)" }}>
                  {Math.round(totals[i])}
                </text>
              )}
              {(i % every === 0 || i === n - 1) && (
                <text x={cx + w / 2} y={H - 4} textAnchor="middle">
                  {l}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {stacks.length > 1 && (
        <div className="legend">
          {stacks.map((s) => (
            <span key={s.label}>
              <i style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** 가로 막대 목록 */
export function HBars({ rows }: { rows: { label: string; value: number; note?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div style={{ display: "grid", gridTemplateColumns: "72px 1fr 28px", gap: "8px 10px", alignItems: "center", fontSize: 13 }}>
      {rows.map((r) => (
        <div key={r.label} style={{ display: "contents" }}>
          <span style={{ color: "var(--muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.label}</span>
          <div className="bar">
            <i style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
          <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{r.value}</span>
        </div>
      ))}
    </div>
  );
}

/** 1년 잔디 (주 = 세로 한 줄) */
export function Heatmap({ cells, levels = 4, label }: { cells: { day: string; value: number }[]; levels?: number; label: string }) {
  const max = Math.max(1, ...cells.map((c) => c.value));
  const first = cells[0] ? (new Date(cells[0].day + "T00:00:00Z").getUTCDay() + 6) % 7 : 0;
  const pad = Array.from({ length: first }, (_, i) => <i key={`p${i}`} style={{ background: "transparent" }} />);
  const shade = (v: number) => {
    if (v <= 0) return "var(--line)";
    const k = Math.min(levels, Math.ceil((v / max) * levels));
    return `color-mix(in srgb, var(--green) ${25 + (k / levels) * 75}%, transparent)`;
  };
  const total = cells.reduce((s, c) => s + c.value, 0);
  return (
    <div role="img" aria-label={`${label}: 1년 동안 ${total}`} style={{ overflowX: "auto" }}>
      <div className="heat" style={{ minWidth: 520 }}>
        {pad}
        {cells.map((c) => (
          <i key={c.day} title={`${c.day} · ${c.value}`} style={{ background: shade(c.value) }} />
        ))}
      </div>
    </div>
  );
}

/** 면 그래프: 선 아래를 옅게 채우고 마지막 점을 찍어요. 작게 쓰면 스파크라인. */
export function Area({
  values,
  height = 90,
  color = "var(--accent)",
  label,
  baseline = true,
  dot = true,
  min: fixedMin,
  width = 320,
}: {
  values: (number | null)[];
  height?: number;
  color?: string;
  label: string;
  baseline?: boolean;
  dot?: boolean;
  min?: number;
  width?: number;
}) {
  const id = "g" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const W = width;
  const H = height;
  const pad = { t: 6, b: baseline ? 4 : 2, x: 3 };
  const pts = values.map((v, i) => ({ v, i })).filter((p): p is { v: number; i: number } => p.v !== null);
  const n = values.length;
  if (pts.length === 0) return <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}: 기록 없음`} />;
  const max = Math.max(...pts.map((p) => p.v));
  const min = fixedMin ?? Math.min(0, ...pts.map((p) => p.v));
  const span = max - min || 1;
  const x = (i: number) => pad.x + (n <= 1 ? (W - 2 * pad.x) : (i / (n - 1)) * (W - 2 * pad.x));
  const y = (v: number) => pad.t + (1 - (v - min) / span) * (H - pad.t - pad.b);
  const line = smoothPath(pts.map((p) => ({ x: x(p.i), y: y(p.v) })));
  const last = pts[pts.length - 1];
  const fill = `${line}L${r1(x(last.i))},${H - pad.b}L${r1(x(pts[0].i))},${H - pad.b}Z`;
  return (
    <svg className="chart area" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}: 마지막 ${Math.round(last.v * 10) / 10}, 가장 높을 때 ${Math.round(max * 10) / 10}`}>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.32" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {baseline && <line x1="0" x2={W} y1={H - pad.b} y2={H - pad.b} stroke="var(--line)"/>}
      <path className="soak" d={fill} fill={`url(#${id})`} />
      <path className="draw" pathLength={1} d={line} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
      {dot && <circle className="pulse" cx={r1(x(last.i))} cy={r1(y(last.v))} r="3" fill={color} />}
    </svg>
  );
}
