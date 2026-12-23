import { useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { Login } from "./Login";
import { useData, type Store } from "./store";
import { FolderFan } from "./FolderFan";
import { FolderPanel } from "./FolderPanel";
import { Board } from "./Board";
import { TaskSheet } from "./TaskSheet";
import { Habits } from "./Habits";
import { Review } from "./Review";
import { daysBetween, dayKey, doneDay, folderProgress, fromNow, isBehind, parseDay, streak, weekRate } from "./logic";
import type { Energy, Task } from "./types";

const DISCHARGE = "2027-03-15";
type View = "today" | "folders" | "habits" | "review";
type Theme = "light" | "dark";

function useLocal<T extends string>(key: string, initial: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => (localStorage.getItem(key) as T) || initial);
  return [v, (x: T) => { localStorage.setItem(key, x); setV(x); }];
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!ready) return <div className="splash" aria-busy="true" />;
  if (!session) return <Login />;
  return <Shell />;
}

function Shell() {
  const [claimed, setClaimed] = useState(false);
  useEffect(() => {
    // First sign-in takes over the rows copied from Notion; later calls change nothing.
    supabase.rpc("claim_import").then(() => setClaimed(true), () => setClaimed(true));
  }, []);
  const store = useData(claimed);
  return <Dashboard store={store} />;
}

function Dashboard({ store }: { store: Store }) {
  const { data, loading, error, setError } = store;
  const [theme, setTheme] = useLocal<Theme>("lp-theme", window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  const [energy, setEnergy] = useLocal<Energy>("lp-energy", "mid");
  const [view, setView] = useState<View>("today");
  const [sel, setSel] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ task: Task | null; folderId: string | null } | null>(null);
  const today = useMemo(() => parseDay(dayKey(new Date())), []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0a0b0d" : "#e3e4e7");
  }, [theme]);

  const live = useMemo(() => data.folders.filter((f) => f.status === "active" && (!f.end_date || f.end_date >= dayKey(today)) && !f.parent_id), [data.folders, today]);
  const fan = useMemo(() => [...live].sort((a, b) => (a.end_date ?? "9999").localeCompare(b.end_date ?? "9999")), [live]);
  const current = fan.find((f) => f.id === sel) ?? fan.find((f) => folderProgress(f, data.folders, data.tasks, today).total > 0) ?? fan[0];

  const tk = dayKey(today);
  const leaves = data.tasks.filter((t) => !data.tasks.some((c) => c.parent_id === t.id));
  const openToday = leaves.filter((t) => t.state !== "done" && (t.state === "doing" || (t.due && t.due <= tk)));
  const doneToday = leaves.filter((t) => doneDay(t) === tk).length;
  const wk = weekRate(leaves, today);
  const st = streak(data.tasks, data.logs, today);
  const late = fan.filter((f) => isBehind(folderProgress(f, data.folders, data.tasks, today)));

  const dates = useMemo(() => {
    const list = fan.filter((f) => f.end_date && daysBetween(today, parseDay(f.end_date)) <= 120).map((f) => ({ d: f.end_date!, what: `${f.name} 마감`, strong: false }));
    list.push({ d: DISCHARGE, what: "전역", strong: true });
    return list.sort((a, b) => a.d.localeCompare(b.d)).slice(0, 5);
  }, [fan, today]);

  const greet = (() => { const h = new Date().getHours(); return h < 6 ? "늦은 밤이에요" : h < 12 ? "좋은 아침이에요" : h < 18 ? "좋은 오후예요" : "좋은 저녁이에요"; })();
  const dDay = daysBetween(today, parseDay(DISCHARGE));

  async function saveSheet(patch: Partial<Task> & { title: string }) {
    if (sheet?.task) await store.patchTask(sheet.task.id, patch);
    else await store.addTask(patch);
    setSheet(null);
  }

  const nav: { key: View; label: string; d: string }[] = [
    { key: "today", label: "오늘", d: "M4 11l8-7 8 7v9h-5v-6H9v6H4z" },
    { key: "folders", label: "폴더", d: "M3 7h7l2 2h9v11H3z" },
    { key: "habits", label: "습관", d: "M12 3v18M3 12h18" },
    { key: "review", label: "회고", d: "M5 4h14v16H5zM9 9h6M9 13h6" },
  ];

  const fanBlock = fan.length > 0 && current && (
    <div className="fan-block">
      <div className="fan-label"><span className="chip">폴더 {fan.length}</span><span className="meta">카드를 누르면 그 폴더가 앞으로 나와요</span></div>
      <FolderFan folders={fan} all={data.folders} tasks={data.tasks} selected={current.id} onSelect={setSel} today={today} />
      <FolderPanel folder={current} all={data.folders} tasks={data.tasks} today={today}
        onOpenTask={(id) => setSheet({ task: data.tasks.find((t) => t.id === id) ?? null, folderId: null })}
        onDone={(id) => store.setState(id, "done")}
        onAdd={(fid) => setSheet({ task: null, folderId: fid })} />
    </div>
  );

  return (
    <div className={`app view-${view}`}>
      <nav className="rail" aria-label="메뉴">
        <span className="brand-dot" aria-hidden="true">한</span>
        <div className="rail-pill">
          {nav.map((n) => (
            <button key={n.key} className={view === n.key ? "on" : ""} aria-label={n.label} aria-current={view === n.key ? "page" : undefined} onClick={() => setView(n.key)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d={n.d} /></svg>
            </button>
          ))}
        </div>
        <button className="rail-out" aria-label="로그아웃" onClick={() => supabase.auth.signOut()}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" /></svg>
        </button>
      </nav>

      <main className="main">
        <header className="top">
          <div>
            <h1 className="hello">{greet}, 한서님</h1>
            <div className="meta">{today.getMonth() + 1}월 {today.getDate()}일 {["일", "월", "화", "수", "목", "금", "토"][today.getDay()]}요일 · 전역까지 D-{dDay}</div>
          </div>
          <div className="top-tools">
            <div className="seg pill" role="radiogroup" aria-label="오늘 에너지">
              {([["high", "가득"], ["mid", "보통"], ["low", "쉬엄쉬엄"]] as [Energy, string][]).map(([k, label]) => (
                <button key={k} role="radio" aria-checked={energy === k} className={energy === k ? "on" : ""} onClick={() => setEnergy(k)}>{label}</button>
              ))}
            </div>
            <button className="icon-btn" aria-label={theme === "dark" ? "밝게 보기" : "어둡게 보기"} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
              {theme === "dark"
                ? <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5" /></svg>
                : <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></svg>}
            </button>
            <button className="btn primary add" onClick={() => setSheet({ task: null, folderId: current?.id ?? null })}>+ 할 일</button>
          </div>
        </header>

        {error && <div className="toast" role="alert" onClick={() => setError(null)}>{error}</div>}

        <section className="metrics glass" aria-label="오늘 숫자">
          <Metric label="오늘 할 일" value={String(openToday.length)} unit={`· 끝냄 ${doneToday}`} chip={openToday.length ? `${openToday.length}개 남음` : "다 했어요"} d="M5 12l4 4 10-10" />
          <Metric label="이번 주 달성" value={String(wk.pct)} unit="%" chip={`${wk.done} / ${wk.total}`} d="M4 18l5-6 4 3 7-9" />
          <Metric label="연속 기록" value={String(st)} unit="일" chip={st >= 3 ? "이어 가는 중" : "오늘 한 걸음"} d="M12 3c2 4 6 5 6 10a6 6 0 0 1-12 0c0-3 2-4 3-7 1 2 2 3 3 3" />
          <Metric label="계획보다 늦은 폴더" value={String(late.length)} unit="개" chip={late.length ? late[0].name : "없음"} warn={late.length > 0} d="M12 7v6M12 17h.01M4 20h16L12 4z" />
        </section>

        {loading && data.tasks.length === 0 ? <div className="glass loading">불러오는 중…</div> : (
          <>
            {(view === "today" || view === "folders") && (
              <div className={`grid ${view}`}>
                <div className="left">{fanBlock}</div>
                {view === "today" && (
                  <div className="right">
                    <Board tasks={data.tasks} folders={data.folders} energy={energy} today={today}
                      onOpen={(id) => setSheet({ task: data.tasks.find((t) => t.id === id) ?? null, folderId: null })}
                      onMove={(id, s) => store.setState(id, s)} />
                    <section className="glass dates" aria-label="다가오는 날">
                      <div className="row-between"><h2 className="h">다가오는 날</h2><span className="meta">마감과 큰 일정</span></div>
                      {dates.map((x) => (
                        <div className="date-row" key={x.d + x.what}>
                          <span className="when">{fromNow(parseDay(x.d), today)}</span>
                          <span className="num d">{parseDay(x.d).getMonth() + 1}/{parseDay(x.d).getDate()}</span>
                          <span className="what">{x.what}</span>
                          <span className={`pip ${x.strong ? "strong" : ""}`} />
                        </div>
                      ))}
                    </section>
                  </div>
                )}
                {view === "folders" && (
                  <div className="right">
                    <section className="glass folder-list" aria-label="모든 폴더">
                      <h2 className="h">모든 폴더</h2>
                      {data.areas.map((a) => {
                        const fs = data.folders.filter((f) => f.area_id === a.id && !f.parent_id);
                        if (!fs.length) return null;
                        return (
                          <div key={a.id} className="area">
                            <div className="eyebrow">{a.name}</div>
                            {fs.map((f) => {
                              const p = folderProgress(f, data.folders, data.tasks, today);
                              return (
                                <button key={f.id} className={`folder-line ${current?.id === f.id ? "on" : ""}`} onClick={() => { setSel(f.id); }}>
                                  <span className="fl-name">{f.name}</span>
                                  <span className="fl-bar"><span style={{ width: `${p.pct ?? 0}%` }} />{p.expected !== null && <i style={{ left: `${p.expected}%` }} />}</span>
                                  <span className={`fl-pct num ${isBehind(p) ? "warn" : ""}`}>{p.pct ?? "–"}%</span>
                                </button>
                              );
                            })}
                          </div>
                        );
                      })}
                    </section>
                  </div>
                )}
              </div>
            )}
            {view === "habits" && <div className="grid single"><Habits habits={data.habits} logs={data.logs} today={today} onToggle={store.toggleHabit} /></div>}
            {view === "review" && <div className="grid single"><Review reviews={data.reviews} tasks={data.tasks} today={today} onSave={store.saveReview} /></div>}
          </>
        )}
      </main>

      <nav className="bottom-nav" aria-label="메뉴">
        {nav.map((n) => (
          <button key={n.key} className={view === n.key ? "on" : ""} aria-current={view === n.key ? "page" : undefined} onClick={() => setView(n.key)}>{n.label}</button>
        ))}
      </nav>
      <button className="fab" aria-label="할 일 더하기" onClick={() => setSheet({ task: null, folderId: current?.id ?? null })}>+</button>

      {sheet && <TaskSheet task={sheet.task} folderId={sheet.folderId} folders={data.folders} onClose={() => setSheet(null)} onSave={saveSheet} />}
    </div>
  );
}

function Metric({ label, value, unit, chip, d, warn }: { label: string; value: string; unit: string; chip: string; d: string; warn?: boolean }) {
  return (
    <div className="metric">
      <span className="metric-icon"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d={d} /></svg></span>
      <div className="metric-body">
        <div className="meta">{label}</div>
        <div><span className="num metric-num">{value}</span><span className="metric-unit">{unit}</span></div>
      </div>
      <span className={`chip ${warn ? "warn" : "acc"}`}>{chip}</span>
    </div>
  );
}
