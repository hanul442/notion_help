import { useEffect, useState } from "react";
import { habitCount, isOverdue } from "../../../shared/analytics";
import { addDays, dayNumber, weekday } from "../../../shared/dates";
import { fmtLong, fmtDay } from "../ui";
import type { ScreenProps } from "../App";
import { PeriodReviewCard } from "../period";

export function Review({ snap, store, go }: ScreenProps) {
  const today = snap.days.find((d) => d.date === snap.today);
  const [form, setForm] = useState({
    keep: today?.keep ?? "",
    problem: today?.problem ?? "",
    try: today?.try ?? "",
  });
  const [saved, setSaved] = useState("");
  const [tab, setTab] = useState<"review" | "memo">("review");
  useEffect(
    () =>
      setForm({
        keep: today?.keep ?? "",
        problem: today?.problem ?? "",
        try: today?.try ?? "",
      }),
    [today?.id],
  );
  const recent = [...snap.days]
    .filter((d) => d.date < snap.today)
    .reverse()
    .slice(0, 7);
  const save = async (k: "keep" | "problem" | "try") => {
    if ((today?.[k] ?? "") === form[k]) return;
    await store.saveReview({ [k]: form[k] });
    setSaved("저장했어요");
    setTimeout(() => setSaved(""), 1500);
  };
  const KRT = [
    ["keep", "잘한 것", "Keep", "오늘 잘 된 것 하나"],
    ["problem", "아쉬운 것", "Problem", "걸렸던 것 하나"],
    ["try", "내일 해 볼 것", "Try", "내일 바꿔 볼 것 하나"],
  ] as const;
  return (
    <>
      <div className="seg" role="tablist" aria-label="회고·메모" style={{ marginBottom: 12 }}>
        <button role="tab" aria-selected={tab === "review"} className={tab === "review" ? "on" : ""} onClick={() => setTab("review")}>
          회고
        </button>
        <button role="tab" aria-selected={tab === "memo"} className={tab === "memo" ? "on" : ""} onClick={() => setTab("memo")}>
          메모 {snap.memos.length}
        </button>
      </div>

      {tab === "review" && (
        <div className="view" key="review">
          <OverdueAsk snap={snap} store={store} />
          {/* 오늘 회고: 세 장의 카드 */}
          <div className="section-head">
            <span>오늘 회고</span>
            <small aria-live="polite">{saved || (!today ? "처음 적을 때 오늘 회고를 만들어요" : "")}</small>
          </div>
          <div className="krt">
            {KRT.map(([k, l, en, ph]) => (
              <label className={`card krt-card krt-${k}`} key={k} htmlFor={`rv-${k}`}>
                <span className="krt-head">
                  <i className="krt-dot" aria-hidden="true" />
                  {l} <small>{en}</small>
                </span>
                <textarea id={`rv-${k}`} rows={3} placeholder={ph} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} onBlur={() => save(k)} />
              </label>
            ))}
          </div>
          <div className="grid two" style={{ marginTop: 12 }}>
            <div className="card">
              <h2>
                지난 7일 <small>습관 · 세 줄</small>
              </h2>
              {recent.length === 0 && <div className="empty">아직 지난 회고가 없어요.</div>}
              <ol className="vtl">
                {recent.map((d) => (
                  <li className="vtl-item" key={d.id}>
                    <span className="vtl-date">
                      {fmtLong(d.date)} <span className="tag green">습관 {habitCount(d)}/5</span>
                    </span>
                    {[d.keep, d.problem, d.try].some(Boolean) ? (
                      <div className="vtl-lines">
                        {d.keep && (
                          <div>
                            <i className="krt-dot k" />
                            {d.keep}
                          </div>
                        )}
                        {d.problem && (
                          <div>
                            <i className="krt-dot p" />
                            {d.problem}
                          </div>
                        )}
                        {d.try && (
                          <div>
                            <i className="krt-dot t" />
                            {d.try}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="meta faint">세 줄은 비어 있어요.</div>
                    )}
                  </li>
                ))}
              </ol>
            </div>
            <PeriodReviewCard snap={snap} store={store} />
          </div>
          <button className="btn" style={{ marginTop: 12 }} onClick={() => go("stats")}>
            이번 달 월간 리뷰 보기
          </button>
        </div>
      )}

      {tab === "memo" && (
        <div className="view card" key="memo">
          <h2>
            메모 <small>정리 안 끝난 것 {snap.memos.length} · 본 것 → 핵심 한 줄 → 내 생각</small>
          </h2>
          {snap.memos.length === 0 && <div className="empty">정리할 메모가 없어요.</div>}
          {snap.memos.map((m) => (
            <div className="row" key={m.id}>
              <div className="grow">
                <div className="title">{m.name || "(이름 없음)"}</div>
                <div className="meta">{[m.type, snap.folders.find((f) => f.id === m.folderId)?.name, fmtDay(m.createdAt)].filter(Boolean).join(" · ")}</div>
              </div>
              <button className="btn small" onClick={() => store.memoDone(m.id)}>
                정리 끝
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

/** 하루 끝에 마감 지난 할 일을 하나씩 정리해요: 미루기·끝냄·버리기 (2026-12-29 한서님: 매일 물어보기). */
function OverdueAsk({ snap, store }: Pick<ScreenProps, "snap" | "store">) {
  const [moving, setMoving] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const today = snap.today;
  const late = snap.tasks.filter((t) => isOverdue(t, today)).sort((a, b) => (a.deadline ?? "").localeCompare(b.deadline ?? ""));
  if (late.length === 0) return null;
  const sunday = weekday(today) === 6 ? addDays(today, 7) : addDays(today, 6 - weekday(today));
  const options: [string, string][] = [
    ["내일", addDays(today, 1)],
    [weekday(today) === 6 ? "다음 주 일요일" : "이번 주 일요일", sunday],
    ["일주일 뒤", addDays(today, 7)],
  ];
  const folderName = (id: string | null) => snap.folders.find((f) => f.id === id)?.name;
  return (
    <div className="card overdue-ask">
      <h2>
        마감 지난 할 일 {late.length}개 <small>오늘 회고 전에 하나씩 정리해요</small>
      </h2>
      {(all ? late : late.slice(0, 5)).map((t) => {
        const days = dayNumber(today) - dayNumber(t.deadline!);
        return (
          <div className="overdue-row" key={t.id}>
            <div className="grow">
              <div className="title">{t.name || "(이름 없음)"}</div>
              <div className="meta">
                <span className="bad">
                  마감 {fmtDay(t.deadline!)} · {days}일 지남
                </span>
                {folderName(t.folderId) ? ` · ${folderName(t.folderId)}` : ""}
              </div>
            </div>
            {moving === t.id ? (
              <div className="overdue-actions">
                {options.map(([l, d]) => (
                  <button
                    key={l}
                    className="btn small"
                    onClick={() => {
                      setMoving(null);
                      void store.patchTask(t.id, { deadline: d });
                    }}
                  >
                    {l}
                  </button>
                ))}
                <input
                  type="date"
                  aria-label="다른 날로 미루기"
                  min={addDays(today, 1)}
                  onChange={(e) => {
                    if (!e.target.value) return;
                    setMoving(null);
                    void store.patchTask(t.id, { deadline: e.target.value });
                  }}
                />
                <button className="btn small ghost" onClick={() => setMoving(null)}>
                  그만두기
                </button>
              </div>
            ) : (
              <div className="overdue-actions">
                <button className="btn small" onClick={() => setMoving(t.id)}>
                  미루기
                </button>
                <button className="btn small" onClick={() => store.patchTask(t.id, { done: true })}>
                  끝냄
                </button>
                <button className="btn small ghost danger-text" onClick={() => store.trash("task", t.id)}>
                  버리기
                </button>
              </div>
            )}
          </div>
        );
      })}
      {late.length > 5 && (
        <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => setAll((v) => !v)}>
          {all ? "5개만 보기" : `${late.length - 5}개 더 보기`}
        </button>
      )}
    </div>
  );
}
