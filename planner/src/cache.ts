import type { Env } from "./env";
import type { Snapshot } from "./snapshot";

/**
 * 캐시 규칙
 * - 화면은 늘 KV의 묶음을 바로 받아요. 노션을 기다리지 않아요.
 * - 묶음이 FRESH_MS 보다 오래됐으면 응답은 그대로 주고 뒤에서 새로 읽어요.
 * - 5분 크론이 미리 새로 읽어 둬요.
 * - 화면에서 고친 건 노션에 쓴 뒤 KV 묶음도 바로 고쳐요.
 */
export const KEY = "snapshot:v1";
const LOCK = "snapshot:refreshing";
export const FRESH_MS = 60_000;

export async function readSnapshot(env: Env): Promise<Snapshot | null> {
  return (await env.CACHE.get<Snapshot>(KEY, "json")) ?? null;
}

export async function writeSnapshot(env: Env, s: Snapshot) {
  await env.CACHE.put(KEY, JSON.stringify(s));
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
