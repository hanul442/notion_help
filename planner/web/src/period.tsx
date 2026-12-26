// 주·달·분기·년 회고 쓰기
import { useEffect, useState } from "react";
import { isDone } from "../../shared/analytics";
import type { PeriodKind, PeriodReview, Snapshot } from "../../shared/types";
import { HABIT_KEYS } from "../../shared/types";
import type { Store } from "./store";
import { fmtDay, notionUrl } from "./ui";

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
