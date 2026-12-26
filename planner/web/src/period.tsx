// 주·달·분기·년 회고 쓰기
import { useEffect, useState } from "react";
import { energyDays, isDone } from "../../shared/analytics";
import { Bars } from "./charts";
import type { PeriodKind, PeriodReview, Snapshot } from "../../shared/types";
import { HABIT_KEYS } from "../../shared/types";
import type { Store } from "./store";
import { fmtDay, notionUrl, wd } from "./ui";

export const ENERGY_COLOR = { 풀: "var(--accent)", 보통: "var(--sage)", 저전력: "var(--faint)", 없음: "var(--line-2)" } as const;

/** 날마다 끝낸 일 막대, 색은 그날 에너지 */
export function EnergyBars({ snap, start, end }: { snap: Snapshot; start: string; end: string }) {
  const rows = energyDays(snap.days, snap.tasks, start, end < snap.today ? end : snap.today);
  if (!rows.length) return null;
  const keys = ["풀", "보통", "저전력", "없음"] as const;
  const lows = rows.filter((r) => r.energy === "저전력");
  const avg = (xs: typeof rows) => (xs.length ? Math.round((xs.reduce((s, r) => s + r.done, 0) / xs.length) * 10) / 10 : null);
  const lowAvg = avg(lows);
  const otherAvg = avg(rows.filter((r) => r.energy && r.energy !== "저전력"));
  return (
    <div style={{ marginBottom: 12 }}>
      <Bars
        labels={rows.map((r) => (rows.length <= 7 ? wd(r.day) : fmtDay(r.day)))}
        stacks={keys.map((k) => ({ label: k === "없음" ? "에너지 안 고름" : k, color: ENERGY_COLOR[k], values: rows.map((r) => ((r.energy ?? "없음") === k ? r.done : 0)) }))}
        height={120}
      />
      <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
        막대는 그날 끝낸 일, 색은 그날 고른 에너지예요.
        {lowAvg !== null && otherAvg !== null && ` 저전력 날은 평균 ${lowAvg}개, 다른 날은 ${otherAvg}개 끝냈어요.`}
      </div>
    </div>
  );
}

const KIND_LABEL: Record<PeriodKind, string> = { week: "주간", month: "월간", quarter: "분기", year: "연간" };
const KINDS: PeriodKind[] = ["week", "month", "quarter", "year"];
type Field = "highlight" | "keep" | "problem" | "try";
const FIELDS: [Field, string][] = [
  ["highlight", "가장 기억에 남는 것"],
  ["keep", "잘한 것 (Keep)"],
  ["problem", "아쉬운 것 (Problem)"],
  ["try", "다음에 해 볼 것 (Try)"],
];

/** 이 기간 숫자: 끝낸 일, 마감 지킨 비율, 습관 달성률 */
export function periodStats(snap: Snapshot, p: PeriodReview) {
  const inP = (d: string | null) => !!d && d >= p.start && d <= p.end;
  const done = snap.tasks.filter((t) => inP(t.completedAt)).length;
  const due = snap.tasks.filter((t) => inP(t.firstDeadline ?? t.deadline) && !(t.state === "취소"));
  const kept = due.filter((t) => isDone(t) && t.completedAt! <= (t.firstDeadline ?? t.deadline)!).length;
  const end = p.end < snap.today ? p.end : snap.today;
  const days = snap.days.filter((d) => d.date >= p.start && d.date <= end);
  const checks = days.reduce((s, d) => s + HABIT_KEYS.filter((k) => d.habits[k]).length, 0);
  const spanDays = Math.max(1, Math.round((Date.parse(end) - Date.parse(p.start)) / 86_400_000) + 1);
  return { done, due: due.length, kept, habitPct: Math.round((checks / (spanDays * HABIT_KEYS.length)) * 100) };
}

export function PeriodReviewCard({ snap, store }: { snap: Snapshot; store: Store }) {
  const [kind, setKind] = useState<PeriodKind>("week");
  const list = (snap.periods ?? []).filter((p) => p.kind === kind && p.start <= snap.today).sort((a, b) => b.start.localeCompare(a.start));
  const [id, setId] = useState<string | null>(null);
  const cur = list.find((p) => p.id === id) ?? list[0] ?? null;
  const [form, setForm] = useState<Record<Field, string>>({ highlight: "", keep: "", problem: "", try: "" });
  const [saved, setSaved] = useState("");
  useEffect(() => {
    setForm({ highlight: cur?.highlight ?? "", keep: cur?.keep ?? "", problem: cur?.problem ?? "", try: cur?.try ?? "" });
  }, [cur?.id]);
  const flash = () => (setSaved("저장했어요"), setTimeout(() => setSaved(""), 1500));
  const save = async (k: Field) => {
    if (!cur || (cur[k] ?? "") === form[k]) return;
    await store.savePeriod(cur.id, { [k]: form[k] });
    flash();
  };
  const st = cur ? periodStats(snap, cur) : null;
  return (
    <div className="card" style={{ gridColumn: "1 / -1" }}>
      <h2>
        기간 회고 <small aria-live="polite">{saved}</small>
      </h2>
      <div className="chips" style={{ marginBottom: 10 }}>
        {KINDS.map((k) => (
          <button key={k} className={`chip${kind === k ? " on" : ""}`} onClick={() => (setKind(k), setId(null))}>
            {KIND_LABEL[k]}
          </button>
        ))}
      </div>
      {!cur ? (
        <div className="empty">{KIND_LABEL[kind]} 회고 페이지가 아직 없어요. 노션 review-sync 가 자정에 만들어요.</div>
      ) : (
        <>
          <div className="field">
            <label htmlFor="pr-pick">어느 {KIND_LABEL[kind]} 회고인지</label>
            <select id="pr-pick" value={cur.id} onChange={(e) => setId(e.target.value)}>
              {list.slice(0, 8).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name || p.start} ({fmtDay(p.start)}~{fmtDay(p.end)}){p.done ? " · 다 씀" : ""}
                </option>
              ))}
            </select>
          </div>
          {st && (
            <div className="stats" style={{ marginBottom: 10 }}>
              <div className="card stat">
                <div className="label">끝낸 일</div>
                <div className="num">{st.done}</div>
              </div>
              <div className="card stat">
                <div className="label">마감 지킨 비율</div>
                <div className="num">
                  {st.due ? Math.round((st.kept / st.due) * 100) : "–"}
                  <small>{st.due ? "%" : ""}</small>
                </div>
              </div>
              <div className="card stat">
                <div className="label">습관 달성률</div>
                <div className="num">
                  {st.habitPct}
                  <small>%</small>
                </div>
              </div>
            </div>
          )}
          {(cur.kind === "week" || cur.kind === "month") && <EnergyBars snap={snap} start={cur.start} end={cur.end} />}
          {cur.tier && (
            <div className="muted" style={{ fontSize: 12, whiteSpace: "pre-wrap", marginBottom: 10 }}>
              {cur.tier}
            </div>
          )}
          {FIELDS.map(([k, l]) => (
            <div className="field" key={k}>
              <label htmlFor={`pr-${k}`}>{l}</label>
              <textarea id={`pr-${k}`} rows={2} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} onBlur={() => save(k)} />
            </div>
          ))}
          <div className="field">
            <label>만족도</label>
            <div className="chips">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <button key={n} className={`chip${cur.score === n ? " on" : ""}`} aria-pressed={cur.score === n} onClick={() => (store.savePeriod(cur.id, { score: cur.score === n ? null : n }), flash())}>
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button className={`btn${cur.done ? "" : " primary"}`} onClick={() => (store.savePeriod(cur.id, { done: !cur.done }), flash())}>
              {cur.done ? "다 쓴 표시 지우기" : "다 썼어요"}
            </button>
            <a className="btn ghost" href={notionUrl(cur.id)} target="_blank" rel="noreferrer">
              노션에서 열기
            </a>
          </div>
        </>
      )}
    </div>
  );
}
