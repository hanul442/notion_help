// 티어 표시 부품
import type { CSSProperties } from "react";
import { CountUp } from "./ui";
import { seasonDaysLeft, seasonLabel, type AreaScore, type TierInfo } from "../../shared/tier";

const tc = (t: TierInfo) => ({ "--tc": t.color }) as CSSProperties;
const n = (v: number) => v.toLocaleString("ko-KR");

export function TierBadge({ t }: { t: TierInfo }) {
  return (
    <span className="tier-badge" style={tc(t)} title={t.label}>
      {t.name}
    </span>
  );
}

export function TierBar({ t }: { t: TierInfo }) {
  return (
    <div className="tier-bar" style={tc(t)} role="img" aria-label={t.next ? `${t.next.label}까지 ${t.pct}%` : "최고 티어"}>
      <i style={{ width: `${Math.max(2, t.pct)}%` }} />
    </div>
  );
}

/** 분야별 한 줄: 이름 · 배지 · 막대 · 점수 */
export function TierRows({ scores }: { scores: AreaScore[] }) {
  return (
    <div className="tier-rows">
      {scores.map((s) => (
        <div key={s.area.id} className="tier-row">
          <span className="nm">{s.area.name}</span>
          <TierBadge t={s.tier} />
          <TierBar t={s.tier} />
          <span className="sc">{n(s.score)}</span>
        </div>
      ))}
    </div>
  );
}

/** 분야 카드: 큰 점수, 다음 티어까지, 점수가 어디서 왔는지 */
export function TierCard({ s, gain, last }: { s: AreaScore; gain?: number | null; last?: AreaScore }) {
  const t = s.tier;
  return (
    <div className="tier-card" style={tc(t)}>
      <div className="top">
        <span style={{ fontWeight: 600 }}>{s.area.name}</span>
        <TierBadge t={t} />
      </div>
      <div className="big">
        <CountUp value={s.score} />
        <small style={{ fontSize: 13, color: "var(--muted)", fontWeight: 500 }}> 점</small>
        {!!gain && gain > 0 && <span className="pts" style={{ marginLeft: 6 }}>이번 주 +{n(gain)}</span>}
      </div>
      <TierBar t={t} />
      <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
        {t.next ? `${t.next.name}까지 ${n(t.toNext)}점` : "최고 티어예요"}
        {last && ` · 지난 시즌 ${last.tier.name} ${n(last.score)}`}
      </div>
      <div className="parts">
        <span>끝낸 할 일 {s.doneTasks}개</span>
        <b>{n(s.tasks)}</b>
        <span>다 끝낸 폴더 {s.doneFolders}개</span>
        <b>{n(s.folders)}</b>
        <span>습관 폴더</span>
        <b>{n(s.habits)}</b>
        <span>업로드</span>
        <b>{n(s.uploads)}</b>
      </div>
    </div>
  );
}

export const seasonText = (season: string, today: string) => `${seasonLabel(season)} 시즌 · ${seasonDaysLeft(today)}일 남음`;
