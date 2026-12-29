import { useState } from "react";
import { energyOf, isDone, isOverdue, isPostponed, stateOf } from "../../../shared/analytics";
import { addDays, weekday } from "../../../shared/dates";
import type { Folder, State, Task } from "../../../shared/types";
import { CountUp, fmtDay, FolderSheet, TaskRow } from "../ui";
import { DataCard } from "../data";
import { AddTask } from "./Projects";
import type { ScreenProps } from "../App";
import { daysLeft } from "../../../shared/trash";

type Tab = "inbox" | "board" | "late" | "folders" | "trash" | "data";
const BOARD: State[] = ["할 일", "진행 중", "막힘", "완료"];
const NEXT: Partial<Record<State, State>> = {
  "할 일": "진행 중",
  "진행 중": "완료",
  막힘: "진행 중",
};

export function Manage({ snap, store, openTask }: ScreenProps) {
  const [tab, setTab] = useState<Tab>("inbox");
  const [energy, setEnergy] = useState<"all" | "big" | "small">("all");
  const [col, setCol] = useState<State>("할 일");
  const [editing, setEditing] = useState<{
    folder: Folder | null;
    parentId?: string | null;
  } | null>(null);
  const { tasks, today } = snap;
  const inbox = tasks.filter((t) => stateOf(t) === "보관함");
  const overdue = tasks.filter((t) => isOverdue(t, today)).sort((a, b) => (a.deadline ?? "").localeCompare(b.deadline ?? ""));
  const postponed = tasks.filter((t) => isPostponed(t) && !isDone(t) && stateOf(t) !== "취소");
  const folders = snap.folders.filter((f) => !f.habits).sort((a, b) => a.name.localeCompare(b.name, "ko"));
  const byEnergy = (t: Task) => energy === "all" || energyOf(t) === energy;
  const inCol = (s: State) =>
    tasks
      .filter((t) => stateOf(t) === s && byEnergy(t))
      .filter((t) => s !== "완료" || (t.completedAt ?? "") >= addDays(today, -6))
      .sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999"));

  // 맨 위 요약: 정리할 것 세 가지를 큰 숫자로, 누르면 그 칸으로
  const SUM: { k: Tab; label: string; n: number; bad?: boolean }[] = [
    { k: "inbox", label: "보관함", n: inbox.length },
    {
      k: "late",
      label: "기한초과",
      n: overdue.length,
      bad: overdue.length > 0,
    },
    { k: "late", label: "연기", n: postponed.length },
  ];
  return (
    <>
      <div className="tiles manage-tiles">
        {SUM.map((x) => (
          <button key={x.label} className={`tile${tab === x.k ? " on" : ""}`} onClick={() => setTab(x.k)}>
            <span className="tile-k">{x.label}</span>
            <span className={`digit tile-v${x.bad ? " bad" : ""}`}>
              <CountUp value={x.n} />
              <small>개</small>
            </span>
          </button>
        ))}
      </div>
      <div className="seg" role="tablist">
        {(
          [
            ["inbox", "보관함"],
            ["board", "상태 보드"],
            ["late", "기한초과·연기"],
            ["folders", "분야·폴더"],
            ["trash", "휴지통"],
            ["data", "가져오기·백업"],
          ] as [Tab, string][]
        ).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </div>

      {tab === "inbox" && (
        <div className="card">
          <h2>
            보관함 <small>붙여넣기로 들어온 할 일이에요. 폴더를 정하고 할 일로 옮겨요.</small>
          </h2>
          {inbox.length === 0 && <div className="empty">보관함이 비었어요. 다 정리했어요.</div>}
          {inbox.map((t) => (
            <div key={t.id}>
              <TaskRow t={t} store={store} today={today} folders={snap.folders} onOpen={openTask} />
              <div
                style={{
                  display: "flex",
                  gap: 6,
                  paddingBottom: 10,
                  borderBottom: "1px solid var(--line)",
                }}
              >
                <select aria-label="폴더" value={t.folderId ?? ""} onChange={(e) => store.patchTask(t.id, { folderId: e.target.value || null })}>
                  <option value="">폴더 없음</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
                <button className="btn small" onClick={() => store.patchTask(t.id, { state: "할 일" })}>
                  할 일로
                </button>
                <button className="btn small" onClick={() => store.patchTask(t.id, { state: "할 일", now: true })}>
                  지금
                </button>
                <button className="btn small ghost" onClick={() => store.patchTask(t.id, { state: "취소" })}>
                  버리기
                </button>
              </div>
            </div>
          ))}
          {inbox.length > 1 && (
            <button className="btn" style={{ marginTop: 10 }} onClick={() => inbox.forEach((t) => store.patchTask(t.id, { state: "할 일" }))}>
              모두 할 일로 옮기기
            </button>
          )}
        </div>
      )}

      {tab === "board" && (
        <>
          <div className="chips" style={{ marginBottom: 10 }}>
            {(
              [
                ["all", "전부"],
                ["big", "에너지 많은 날 · S5·S8"],
                ["small", "쉬엄쉬엄 · S1·S2"],
              ] as const
            ).map(([k, l]) => (
              <button key={k} className={`chip${energy === k ? " on" : ""}`} onClick={() => setEnergy(k)}>
                {l}
              </button>
            ))}
          </div>
          <div className="seg mobile-only" style={{ display: "flex" }}>
            {BOARD.map((s) => (
              <button key={s} className={col === s ? "on" : ""} onClick={() => setCol(s)}>
                {s} {inCol(s).length}
              </button>
            ))}
          </div>
          <div className="board">
            {BOARD.map((s) => (
              <div key={s} className="card board-col" data-on={col === s} style={{ alignSelf: "start" }}>
                <h2>
                  {s}{" "}
                  <small>
                    {inCol(s).length}
                    {s === "완료" ? " · 최근 7일" : ""}
                  </small>
                </h2>
                {inCol(s).length === 0 && <div className="empty">비어 있어요.</div>}
                {inCol(s).map((t) => (
                  <TaskRow
                    key={t.id}
                    t={t}
                    store={store}
                    today={today}
                    folders={snap.folders}
                    onOpen={openTask}
                    extra={
                      NEXT[s] ? (
                        <button className="btn small" aria-label={`${NEXT[s]}로 옮기기`} onClick={() => store.patchTask(t.id, { state: NEXT[s] })}>
                          → {NEXT[s]}
                        </button>
                      ) : null
                    }
                  />
                ))}
                {s === "할 일" && <AddTask store={store} />}
              </div>
            ))}
          </div>
        </>
      )}

      {tab === "late" && (
        <div className="grid two">
          <div className="card">
            <h2>
              기한초과 <small>{overdue.length}개</small>
            </h2>
            {overdue.length === 0 && <div className="empty">마감 지난 일이 없어요.</div>}
            {overdue.map((t) => (
              <TaskRow
                key={t.id}
                t={t}
                store={store}
                today={today}
                folders={snap.folders}
                onOpen={openTask}
                extra={
                  <button
                    className="btn small"
                    onClick={() =>
                      store.patchTask(t.id, {
                        deadline: addDays(today, 6 - weekday(today)),
                      })
                    }
                  >
                    이번 주 일요일로
                  </button>
                }
              />
            ))}
          </div>
          <div className="card">
            <h2>
              연기된 일 <small>처음 마감보다 밀린 것</small>
            </h2>
            {postponed.length === 0 && <div className="empty">연기된 일이 없어요.</div>}
            {postponed.map((t) => (
              <TaskRow
                key={t.id}
                t={t}
                store={store}
                today={today}
                folders={snap.folders}
                onOpen={openTask}
                extra={
                  <span className="tag amber">
                    {fmtDay(t.firstDeadline!)} → {fmtDay(t.deadline!)}
                  </span>
                }
              />
            ))}
          </div>
        </div>
      )}

      {tab === "folders" && (
        <div style={{ marginBottom: 12 }}>
          <button className="btn" onClick={() => setEditing({ folder: null })}>
            + 새 폴더
          </button>
        </div>
      )}
      {tab === "folders" && (
        <div className="grid two">
          {snap.areas.map((a) => {
            // 맨 위 폴더 바로 아래에 하위 폴더를 들여 써서 보여 줘요.
            const tops = folders.filter((f) => f.areaId === a.id && !f.parentId);
            const fs = tops.flatMap((t) => [t, ...folders.filter((c) => c.parentId === t.id)]);
            return (
              <div className="card" key={a.id}>
                <h2>
                  <span>
                    {a.name} <small>폴더 {fs.length}</small>
                  </span>
                </h2>
                {fs.length === 0 && <div className="empty">폴더가 없어요.</div>}
                {fs.map((f) => {
                  const mine = tasks.filter((t) => t.folderId === f.id);
                  return (
                    <div className="row" key={f.id} style={f.parentId ? { paddingLeft: 16 } : undefined}>
                      <div className="grow">
                        <div className="title">
                          {f.parentId ? "└ " : ""}
                          {f.name}
                        </div>
                        <div className="meta">
                          할 일 {mine.filter((t) => !isDone(t) && stateOf(t) !== "취소").length} · 끝낸 일 {mine.filter(isDone).length}
                          {f.end ? ` · 마감 ${fmtDay(f.end)}` : ""}
                        </div>
                      </div>
                      <button className="btn small ghost" onClick={() => setEditing({ folder: f })}>
                        고치기
                      </button>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
      {tab === "trash" && <TrashCard snap={snap} store={store} />}
      {tab === "data" && <DataCard snap={snap} store={store} />}
      {editing && <FolderSheet folder={editing.folder} parentId={editing.parentId} snap={snap} store={store} onClose={() => setEditing(null)} />}
    </>
  );
}

/** 휴지통: 지운 할 일·폴더를 30일 동안 두고, 되살리거나 영영 지워요. */
function TrashCard({ snap, store }: Pick<ScreenProps, "snap" | "store">) {
  const items = snap.trash ?? [];
  const [ask, setAsk] = useState<string | null>(null); // 영영 지울 줄 id, "all" 이면 비우기
  return (
    <div className="card">
      <h2>
        휴지통 <small>지운 날부터 30일 동안 두었다가 저절로 사라져요.</small>
      </h2>
      {items.length === 0 && <div className="empty">휴지통이 비었어요.</div>}
      {items.map((t) => {
        const left = daysLeft(t.deletedAt, snap.today);
        const parts = [t.kind === "folder" ? "폴더" : "할 일", t.folders > 1 ? `하위 폴더 ${t.folders - 1}개` : "", t.kind === "folder" && t.tasks ? `할 일 ${t.tasks}개` : "", t.kind === "task" && t.tasks > 1 ? `하위 할 일 ${t.tasks - 1}개` : ""].filter(Boolean);
        return (
          <div className="row trash-row" key={t.id}>
            <div className="grow">
              <div className="title">{t.name || "(이름 없음)"}</div>
              <div className="meta">
                {parts.join(" · ")} · {fmtDay(t.deletedAt)} 지움 · {left > 0 ? `${left}일 뒤 사라져요` : "오늘 사라져요"}
              </div>
            </div>
            {ask === t.id ? (
              <>
                <button className="btn small ghost" onClick={() => setAsk(null)}>
                  그만두기
                </button>
                <button
                  className="btn small danger"
                  onClick={() => {
                    setAsk(null);
                    void store.purge(t.id);
                  }}
                >
                  영영 지우기
                </button>
              </>
            ) : (
              <>
                <button className="btn small" onClick={() => store.restore(t.id)}>
                  되살리기
                </button>
                <button className="btn small ghost danger-text" aria-label={`${t.name} 영영 지우기`} onClick={() => setAsk(t.id)}>
                  지우기
                </button>
              </>
            )}
          </div>
        );
      })}
      {items.length > 1 &&
        (ask === "all" ? (
          <div className="confirm-box" role="alertdialog" aria-label="휴지통 비우기">
            <p>휴지통의 {items.length}개를 영영 지울까요? 되돌릴 수 없어요.</p>
            <div className="confirm-actions">
              <button className="btn ghost" onClick={() => setAsk(null)}>
                그만두기
              </button>
              <button
                className="btn danger"
                onClick={() => {
                  setAsk(null);
                  void store.purge(null);
                }}
              >
                영영 지우기
              </button>
            </div>
          </div>
        ) : (
          <button className="btn ghost danger-text" style={{ marginTop: 10 }} onClick={() => setAsk("all")}>
            휴지통 비우기
          </button>
        ))}
    </div>
  );
}
