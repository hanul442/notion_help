import { useEffect, useState, type ReactElement } from "react";
import type { Snapshot, Task } from "../../shared/types";
import { useStore, type Store } from "./store";
import { store as ls } from "./storage";
import { CaptureSheet, eulReul, fmtLong, Icon, Sheet, TaskSheet } from "./ui";
import { Home } from "./screens/Home";
import { Projects } from "./screens/Projects";
import { Habits } from "./screens/Habits";
import { Manage } from "./screens/Manage";
import { Stats } from "./screens/Stats";
import { Review } from "./screens/Review";

export type ScreenKey = "home" | "projects" | "habits" | "manage" | "stats" | "review";
export interface ScreenProps {
  snap: Snapshot;
  store: Store;
  openTask: (t: Task) => void;
  openCapture: () => void;
  go: (s: ScreenKey) => void;
}

const SCREENS: { key: ScreenKey; label: string; title: string; icon: string; Comp: (p: ScreenProps) => ReactElement }[] = [
  { key: "home", label: "홈", title: "오늘", icon: "home", Comp: Home },
  { key: "projects", label: "프로젝트", title: "프로젝트", icon: "folder", Comp: Projects },
  { key: "habits", label: "습관", title: "습관", icon: "repeat", Comp: Habits },
  { key: "manage", label: "관리", title: "관리", icon: "sliders", Comp: Manage },
  { key: "stats", label: "성과", title: "성과", icon: "chart", Comp: Stats },
  { key: "review", label: "회고·메모", title: "회고 · 메모", icon: "book", Comp: Review },
];

const readHash = (): ScreenKey => {
  const k = location.hash.replace(/^#\/?/, "") as ScreenKey;
  return SCREENS.some((s) => s.key === k) ? k : "home";
};

// 밝기: 기본은 시간 따라 자동(7시~19시 밝게, 그 밖은 어둡게). 버튼으로 자동 → 밝게 → 어둡게를 돌려요.
type ThemeMode = "auto" | "light" | "dark";
export const themeAt = (d: Date) => (d.getHours() >= 7 && d.getHours() < 19 ? "light" : "dark");
function useTheme() {
  const [mode, setMode] = useState<ThemeMode>(() => {
    const v = ls.get("hangeoreum:theme-mode");
    return v === "light" || v === "dark" ? v : "auto";
  });
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    if (mode !== "auto") return;
    const t = setInterval(() => setClock(new Date()), 60_000);
    return () => clearInterval(t);
  }, [mode]);
  const theme = mode === "auto" ? themeAt(clock) : mode;
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    ls.set("hangeoreum:theme-mode", mode);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#101312" : "#e6e5e1");
  }, [theme, mode]);
  const next = () => setMode((m) => (m === "auto" ? "light" : m === "light" ? "dark" : "auto"));
  return [mode, theme, next] as const;
}

export function App() {
  const store = useStore();
  const [screen, setScreen] = useState<ScreenKey>(readHash);
  const [task, setTask] = useState<Task | null>(null);
  const [capture, setCapture] = useState(false);
  const [more, setMore] = useState(false);
  const [mode, , nextTheme] = useTheme();

  useEffect(() => {
    const on = () => setScreen(readHash());
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  const go = (s: ScreenKey) => {
    location.hash = `#${s}`;
    setMore(false);
    scrollTo(0, 0);
  };

  const { snap } = store;
  const cur = SCREENS.find((s) => s.key === screen)!;

  return (
    <div className="app">
      <nav className="side" aria-label="화면">
        <div className="brand">
          <span className="brand-dot" aria-hidden="true" />
          한 걸음
        </div>
        {SCREENS.map((s) => (
          <button key={s.key} className={screen === s.key ? "on" : ""} aria-current={screen === s.key ? "page" : undefined} onClick={() => go(s.key)}>
            <Icon name={s.icon} size={18} /> {s.label}
          </button>
        ))}
        <div className="spacer" />
        <button onClick={() => setCapture(true)} disabled={!snap}>
          <Icon name="clip" size={18} /> 붙여넣기 · 수집
        </button>
      </nav>

      <main className="main">
        <div className="head">
          <div>
            <div className="sub">{snap ? fmtLong(snap.today) : ""}</div>
            <h1>{cur.title}</h1>
          </div>
          <div className="tools">
            <button className="iconbtn" aria-label="새로 읽기" onClick={() => store.reload(true)} disabled={store.loading}>
              <Icon name="refresh" size={18} />
            </button>
            <button className="iconbtn" aria-label={mode === "auto" ? "밝기: 시간 따라 자동 (누르면 밝게)" : mode === "light" ? "밝기: 밝게 (누르면 어둡게)" : "밝기: 어둡게 (누르면 자동)"} title={mode === "auto" ? "시간 따라 자동" : mode === "light" ? "밝게" : "어둡게"} onClick={nextTheme}>
              <Icon name={mode === "auto" ? "auto" : mode === "light" ? "sun" : "moon"} size={18} />
            </button>
          </div>
        </div>

        {snap ? (
          <div className="screen" key={screen}>
            <cur.Comp snap={snap} store={store} openTask={setTask} openCapture={() => setCapture(true)} go={go} />
          </div>
        ) : (
          <div className="card">
            <div className="empty">{store.error ?? "불러오는 중이에요…"}</div>
          </div>
        )}
      </main>

      <nav className="tabs" aria-label="화면">
        {SCREENS.slice(0, 4).map((s) => (
          <button key={s.key} className={screen === s.key ? "on" : ""} aria-current={screen === s.key ? "page" : undefined} onClick={() => go(s.key)}>
            <Icon name={s.icon} />
            {s.label}
          </button>
        ))}
        <button className={screen === "stats" || screen === "review" ? "on" : ""} onClick={() => setMore(true)}>
          <Icon name="dots" />
          더보기
        </button>
      </nav>

      {more && (
        <Sheet title="더보기" onClose={() => setMore(false)}>
          <div className="grid">
            {SCREENS.slice(4).map((s) => (
              <button key={s.key} className="btn" style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "flex-start" }} onClick={() => go(s.key)}>
                <Icon name={s.icon} size={18} /> {s.label}
              </button>
            ))}
            <button className="btn" style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "flex-start" }} onClick={() => (setMore(false), setCapture(true))} disabled={!snap}>
              <Icon name="clip" size={18} /> 붙여넣기 · 수집
            </button>
          </div>
        </Sheet>
      )}
      {task && snap && <TaskSheet t={task} snap={snap} store={store} onClose={() => setTask(null)} />}
      {capture && snap && <CaptureSheet snap={snap} store={store} onClose={() => setCapture(false)} />}
      {store.undo && !store.error && snap && <UndoToast store={store} />}
      {store.error && snap && (
        <div className="toast" role="alert">
          {store.error}
          <button className="btn small" onClick={() => store.setError(null)}>
            닫기
          </button>
        </div>
      )}
    </div>
  );
}

/** 방금 지운 것을 8초 동안 되돌릴 수 있게 해요. */
function UndoToast({ store }: { store: Store }) {
  const item = store.undo!;
  useEffect(() => {
    const t = setTimeout(store.clearUndo, 8000);
    return () => clearTimeout(t);
  }, [item.id]);
  const what = item.kind === "folder" ? `${item.name} 폴더` : item.name || "할 일";
  return (
    <div className="toast" role="status">
      <span className="toast-text">
        {what}
        {eulReul(what)} 휴지통으로 옮겼어요.
      </span>
      <button className="btn small" onClick={() => store.restore(item.id)}>
        되돌리기
      </button>
    </div>
  );
}
