import { useEffect, useState } from "react";
import { habitCount } from "../../../shared/analytics";
import { fmtLong, notionUrl, fmtDay } from "../ui";
import type { ScreenProps } from "../App";
import { PeriodReviewCard } from "../period";

export function Review({ snap, store, go }: ScreenProps) {
  const today = snap.days.find((d) => d.date === snap.today);
  const [form, setForm] = useState({ keep: today?.keep ?? "", problem: today?.problem ?? "", try: today?.try ?? "" });
  const [saved, setSaved] = useState("");
  useEffect(() => setForm({ keep: today?.keep ?? "", problem: today?.problem ?? "", try: today?.try ?? "" }), [today?.id]);
  const recent = [...snap.days].filter((d) => d.date < snap.today).reverse().slice(0, 7);
  const save = async (k: "keep" | "problem" | "try") => {
    if ((today?.[k] ?? "") === form[k]) return;
    await store.saveReview({ [k]: form[k] });
    setSaved("저장했어요");
    setTimeout(() => setSaved(""), 1500);
  };
  return (
    <div className="grid two">
      <div className="card">
        <h2>
          오늘 회고 세 줄 <small aria-live="polite">{saved}</small>
        </h2>
        {!today && <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>오늘 회고 페이지가 아직 없어서, 처음 적을 때 만들어요.</div>}
        {(
          (
            [
              ["keep", "잘한 것 (Keep)"],
              ["problem", "아쉬운 것 (Problem)"],
              ["try", "내일 해 볼 것 (Try)"],
            ] as const
          ).map(([k, l]) => (
            <div className="field" key={k}>
              <label htmlFor={`rv-${k}`}>{l}</label>
              <textarea id={`rv-${k}`} rows={2} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} onBlur={() => save(k)} />
            </div>
          ))
        )}
        <button className="btn" onClick={() => go("stats")}>
          이번 달 월간 리뷰 보기
        </button>
      </div>
      <div className="card">
        <h2>
          지난 7일 <small>습관 · 세 줄</small>
        </h2>
        {recent.length === 0 && <div className="empty">아직 지난 회고가 없어요.</div>}
        {recent.map((d) => (
          <div className="row" key={d.id} style={{ alignItems: "flex-start" }}>
            <div className="grow">
              <div style={{ fontSize: 13 }}>
                {fmtLong(d.date)} <span className="tag green">습관 {habitCount(d)}/5</span>
              </div>
              {[d.keep, d.problem, d.try].some(Boolean) ? (
                <div className="meta" style={{ whiteSpace: "pre-wrap" }}>
                  {[d.keep && `잘한 것: ${d.keep}`, d.problem && `아쉬운 것: ${d.problem}`, d.try && `해 볼 것: ${d.try}`].filter(Boolean).join("\n")}
                </div>
              ) : (
                <div className="meta faint">세 줄은 비어 있어요.</div>
              )}
            </div>
          </div>
        ))}
      </div>
      <PeriodReviewCard snap={snap} store={store} />
      <div className="card" style={{ gridColumn: "1 / -1" }}>
        <h2>
          메모 <small>정리 안 끝난 것 {snap.memos.length} · 본 것 → 핵심 한 줄 → 내 생각</small>
        </h2>
        {snap.memos.length === 0 && <div className="empty">정리할 메모가 없어요.</div>}
        {snap.memos.map((m) => (
          <div className="row" key={m.id}>
            <div className="grow">
              <div className="title">{m.name || "(이름 없음)"}</div>
              <div className="meta">
                {[m.type, snap.folders.find((f) => f.id === m.folderId)?.name, fmtDay(m.createdAt)].filter(Boolean).join(" · ")}
              </div>
            </div>
            <a className="btn small ghost" href={notionUrl(m.id)} target="_blank" rel="noreferrer">
              열기
            </a>
            <button className="btn small" onClick={() => store.memoDone(m.id)}>
              정리 끝
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
