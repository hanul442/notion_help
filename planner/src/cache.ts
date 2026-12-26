import type { Env } from "./env";
import type { Snapshot, StatPoint } from "../shared/types";

/**
 * 캐시 규칙
 * - 화면은 늘 KV의 묶음을 바로 받아요. 노션을 기다리지 않아요.
 * - 묶음이 FRESH_MS 보다 오래됐으면 응답은 그대로 주고 뒤에서 새로 읽어요.
 * - 5분 크론이 미리 새로 읽어 둬요.
 * - 화면에서 고친 건 노션에 쓴 뒤 KV 묶음도 바로 고쳐요.
 * - 상태별 개수 기록(history)은 따로 두고 하루 한 번만 더해요.
 */
export const KEY = "snapshot:v4";
export const HISTORY_KEY = "history:v1";
const LOCK = "snapshot:refreshing";
export const FRESH_MS = 60_000;

export async function readSnapshot(env: Env): Promise<Snapshot | null> {
  const s = await env.CACHE.get<Snapshot>(KEY, "json");
  return s && s.version === 4 ? s : null;
}

export async function writeSnapshot(env: Env, s: Snapshot) {
  await env.CACHE.put(KEY, JSON.stringify(s));
}

export async function readHistory(env: Env): Promise<StatPoint[]> {
  return (await env.CACHE.get<StatPoint[]>(HISTORY_KEY, "json")) ?? [];
}

export async function writeHistory(env: Env, h: StatPoint[]) {
  await env.CACHE.put(HISTORY_KEY, JSON.stringify(h));
}

export const isStale = (s: Snapshot, now = Date.now()) => now - Date.parse(s.builtAt) > FRESH_MS;

/** 여러 요청이 동시에 새로 읽지 않게 잠깐 표시해 둬요 (KV 최소 보관 60초). */
export async function tryLock(env: Env): Promise<boolean> {
  if (await env.CACHE.get(LOCK)) return false;
  await env.CACHE.put(LOCK, "1", { expirationTtl: 60 });
  return true;
}

export async function unlock(env: Env) {
  await env.CACHE.delete(LOCK);
}
