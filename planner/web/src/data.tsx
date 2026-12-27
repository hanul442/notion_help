// 가져오기·백업: 노션에서 옮긴 파일이나 백업 파일을 D1에 넣고, 지금 데이터를 파일로 받아요.
import { useState } from "react";
import type { Snapshot } from "../../shared/types";
import type { Store } from "./store";

const KIND = "hangeoreum-backup";
type Picked = { name: string; data: any; counts: { folders: number; tasks: number; days: number; periods: number } };

export function DataCard({ snap, store }: { snap: Snapshot; store: Store }) {
  const [picked, setPicked] = useState<Picked | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  const empty = snap.tasks.length === 0 && snap.folders.length === 0;

  const pick = async (file: File | undefined) => {
    setMsg(null);
    setConflict(false);
    setPicked(null);
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (data?.kind !== KIND) throw new Error();
      const n = (k: string) => (Array.isArray(data[k]) ? data[k].length : 0);
      setPicked({ name: file.name, data, counts: { folders: n("folders"), tasks: n("tasks"), days: n("days"), periods: n("periods") } });
    } catch {
      setMsg("한 걸음 백업 파일이 아니에요. 받은 .json 파일을 그대로 골라 주세요.");
    }
  };

  const put = async (replace: boolean) => {
    if (!picked) return;
    setBusy(true);
    const r = await store.importData(picked.data, replace);
    setBusy(false);
    if (r.ok) {
      setMsg(`넣었어요. 폴더 ${r.counts.folders}개, 할 일 ${r.counts.tasks}개, 회고 ${r.counts.days + r.counts.periods}개예요.`);
      setPicked(null);
      setConflict(false);
    } else {
      setConflict(r.conflict);
      setMsg(r.conflict ? "이미 데이터가 있어요. 지금 데이터를 지우고 이 파일로 바꿀 수 있어요." : r.error);
    }
  };

  return (
    <div className="grid two">
      <div className="card">
        <h2>가져오기</h2>
        <p className="muted" style={{ fontSize: 14, marginTop: 0 }}>
          {empty ? "노션에서 옮긴 파일이나 백업 파일을 고르면 여기에 넣어요." : "백업 파일로 되돌릴 때 써요. 지금 데이터는 지우고 파일 내용으로 바뀌어요."}
        </p>
        <input type="file" accept=".json,application/json" aria-label="가져올 파일" onChange={(e) => pick(e.target.files?.[0])} />
        {picked && (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 14 }}>
              {picked.name}: 폴더 {picked.counts.folders} · 할 일 {picked.counts.tasks} · 회고 {picked.counts.days + picked.counts.periods}
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
              {!conflict && (
                <button className="btn primary" disabled={busy} onClick={() => put(false)}>
                  {busy ? "넣는 중…" : "넣기"}
                </button>
              )}
              {conflict && (
                <button className="btn danger" disabled={busy} onClick={() => put(true)}>
                  {busy ? "바꾸는 중…" : "지우고 이 파일로 바꾸기"}
                </button>
              )}
            </div>
          </div>
        )}
        {msg && (
          <p className={conflict ? "warn" : "muted"} style={{ fontSize: 13, marginBottom: 0 }} role="status">
            {msg}
          </p>
        )}
      </div>
      <div className="card">
        <h2>백업 받기</h2>
        <p className="muted" style={{ fontSize: 14, marginTop: 0 }}>
          할 일·폴더·회고 전부를 파일 하나로 받아요. 가끔 받아 두면 언제든 가져오기로 되돌릴 수 있어요.
        </p>
        <a className="btn" href="/api/export" download>
          백업 파일 받기
        </a>
      </div>
    </div>
  );
}
