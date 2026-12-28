import { useState } from "react";
import { NodeView, RingView, TimelineView } from "../views";
import { store as ls } from "../storage";
import { burnUp, computeProgress, isDone, isOpen, projectFolders, subtreeIds, tasksIn } from "../../../shared/analytics";
import { Lines } from "../charts";
import { CountUp, fmtDay, Icon, TaskRow } from "../ui";
import type { ScreenProps } from "../App";

type View = "ring" | "nodes" | "timeline";
const VIEWS: { key: View; label: string; icon: string }[] = [
  { key: "ring", label: "고리", icon: "ring" },
  { key: "nodes", label: "연결", icon: "nodes" },
  { key: "timeline", label: "타임라인", icon: "line" },
];

export function Projects({ snap, store, openTask }: ScreenProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [view, setViewState] = useState<View>(() => (ls.get("hangeoreum:pview") as View) || "ring");
  const [areaId, setAreaId] = useState<string | null>(null);
  const setView = (v: View) => {
    setViewState(v);
    ls.set("hangeoreum:pview", v);
  };
  const folders = projectFolders(snap.folders, snap.tasks);
  const progress = new Map(computeProgress(snap.folders, snap.tasks, snap.today).map((p) => [p.folderId, p]));
  const areaName = (id: string | null) => snap.areas.find((a) => a.id === id)?.name ?? "";
  const sorted = [...folders].sort((a, b) => {
    const pa = progress.get(a.id)!;
    const pb = progress.get(b.id)!;
    const open = (p: typeof pa) => (p.pct === 1 ? 1 : 0);
    return open(pa) - open(pb) || Number(pb.late) - Number(pa.late) || Number(pb.behind) - Number(pa.behind) || (a.end ?? "9999").localeCompare(b.end ?? "9999");
  });

  const f = openId ? snap.folders.find((x) => x.id === openId) : null;
  if (f) {
    const p = progress.get(f.id)!;
    const all = tasksIn(snap.folders, snap.tasks, f.id);
    const open = all.filter(isOpen).sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999"));
    const done = all.filter(isDone).sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? "")).slice(0, 8);
    const bu = burnUp(f, all, snap.today);
    const ids = new Set(subtreeIds(snap.folders, f.id));
    const memos = snap.memos.filter((m) => m.folderId && ids.has(m.folderId));
    const scheduled = open.filter((t) => t.deadline);
    return (
      <>
        <button className="pill" onClick={() => setOpenId(null)} style={{ marginBottom: 12 }}>
          <Icon name="back" size={16} /> 프로젝트
        </button>
        <div className="grid two">
          <div className="card">
            <div className="muted" style={{ fontSize: 12 }}>{areaName(f.areaId)}</div>
            <h2 className="title-lg">{f.name}</h2>
            {f.goal && <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>{f.goal}</div>}
            <div className="bignum">
              <span className="digit pct">
                {p.pct === null ? "–" : <CountUp value={Math.round(p.pct * 100)} />}
                <small>%</small>
              </span>
            </div>
            <div className="bar" style={{ margin: "10px 0 6px" }}>
              <i style={{ width: `${(p.pct ?? 0) * 100}%` }} />
              {p.planned !== null && <b style={{ left: `${p.planned * 100}%` }} />}
            </div>
            <div className="muted" style={{ fontSize: 13 }}>
              {p.done}/{p.total} 끝냄{f.end ? ` · 마감 ${fmtDay(f.end)}` : ""}
              {p.behind && p.planned !== null && <span className="warn"> · 계획보다 {Math.round((p.planned - (p.pct ?? 0)) * 100)}% 늦음</span>}
            </div>
            <h2 style={{ marginTop: 16 }}>
              계획 대비 <small>실선 끝낸 누적 · 점선 계획</small>
            </h2>
            {bu.length > 1 ? (
              <Lines
                labels={bu.map((b) => fmtDay(b.day))}
                series={[
                  { label: "끝낸 누적", color: "var(--green)", values: bu.map((b) => b.done) },
                  { label: "계획", color: "var(--muted)", values: bu.map((b) => b.plan), dashed: true },
                ]}
                max={p.total || 1}
              />
            ) : (
              <div className="empty">할 일이 쌓이면 그래프가 그려져요.</div>
            )}
          </div>
          <div className="card">
            <h2>
              마감 일정표 <small>{scheduled.length}개</small>
            </h2>
            {scheduled.length === 0 && <div className="empty">마감이 잡힌 할 일이 없어요.</div>}
            {scheduled.map((t) => (
              <TaskRow key={t.id} t={t} store={store} today={snap.today} onOpen={openTask} />
            ))}
          </div>
          <div className="card">
            <h2>
              할 일 <small>안 끝난 것 {open.length}</small>
            </h2>
            {open.filter((t) => !t.deadline).map((t) => (
              <TaskRow key={t.id} t={t} store={store} today={snap.today} onOpen={openTask} />
            ))}
            <AddTask folderId={f.id} store={store} />
            {done.length > 0 && <div className="muted" style={{ fontSize: 12, margin: "12px 0 0" }}>최근 끝낸 일</div>}
            {done.map((t) => (
              <TaskRow key={t.id} t={t} store={store} today={snap.today} onOpen={openTask} />
            ))}
          </div>
          <div className="card">
            <h2>
              메모 <small>정리 안 끝난 것</small>
            </h2>
            {memos.length === 0 && <div className="empty">이 폴더에 걸린 메모가 없어요.</div>}
            {memos.map((m) => (
              <div className="row" key={m.id}>
                <div className="grow">
                  <div className="title">{m.name}</div>
                  <div className="meta">{[m.type, fmtDay(m.createdAt)].filter(Boolean).join(" · ")}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="projects">
      <div className="pills big" role="tablist" aria-label="보기">
        {VIEWS.map((v) => (
          <button key={v.key} role="tab" aria-selected={view === v.key} className={view === v.key ? "on" : ""} onClick={() => setView(v.key)}>
            <Icon name={v.icon} size={16} /> {v.label}
          </button>
        ))}
      </div>
      <div className="view" key={view}>
        {view === "ring" && (
          <RingView
            snap={snap}
            onArea={(id) => {
              setAreaId(id);
              setView("nodes");
            }}
          />
        )}
        {view === "nodes" && <NodeView snap={snap} areaId={areaId} setArea={setAreaId} onOpen={setOpenId} />}
        {view === "timeline" && <TimelineView snap={snap} onOpen={setOpenId} />}
      </div>
      {sorted.length === 0 && <div className="empty">할 일이 있는 프로젝트 폴더가 아직 없어요.</div>}
    </div>
  );
}

export function AddTask({ folderId, store }: { folderId?: string | null; store: ScreenProps["store"] }) {
  const [name, setName] = useState("");
  const add = () => {
    if (!name.trim()) return;
    void store.addTask({ name: name.trim(), folderId: folderId ?? null });
    setName("");
  };
  return (
    <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
      <input type="text" aria-label="새 할 일" placeholder="할 일 더하기" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
      <button className="btn" aria-label="더하기" onClick={add}>
        <Icon name="plus" size={18} />
      </button>
    </div>
  );
}
