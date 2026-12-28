import type { Env } from "./env";

/**
 * Cloudflare Access가 붙여 주는 로그인 표(Cf-Access-Jwt-Assertion)를 Worker가 한 번 더 확인해요.
 * Access 설정이 빠지거나 잘못돼도 데이터가 밖으로 나가지 않게 하려는 거예요.
 * 설정값이 비어 있으면 모두 막아요.
 */
export interface AccessResult {
  ok: boolean;
  email?: string;
  reason?: string;
}

interface Jwk extends JsonWebKey {
  kid: string;
}

let certCache: { team: string; at: number; keys: Jwk[] } | null = null;
const CERT_TTL_MS = 60 * 60 * 1000;

const b64urlBytes = (s: string) => {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};
const b64urlJson = (s: string) => JSON.parse(new TextDecoder().decode(b64urlBytes(s)));

async function getKeys(team: string, f: typeof fetch, now: number, refresh = false): Promise<Jwk[]> {
  if (!refresh && certCache && certCache.team === team && now - certCache.at < CERT_TTL_MS) return certCache.keys;
  const res = await f(`https://${team}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error(`Access 인증서를 못 받았어요 (${res.status})`);
  const j: any = await res.json();
  certCache = { team, at: now, keys: j.keys ?? [] };
  return certCache.keys;
}

export function resetAccessCache() {
  certCache = null;
}

/** 잠금 없이 열어 두기 스위치. 대시보드에 넣을 때 따옴표·공백·줄바꿈이 섞여도 "1"·"true"면 켜져요. */
export function skipAccess(v: string | undefined): boolean {
  const t = String(v ?? "").trim().replace(/^["']+|["']+$/g, "").trim().toLowerCase();
  return t === "1" || t === "true" || t === "yes" || t === "on";
}

export async function verifyAccess(
  req: Request,
  env: Env,
  deps: { fetch?: typeof fetch; now?: () => number } = {},
): Promise<AccessResult> {
  if (skipAccess(env.OPEN_ACCESS) || skipAccess(env.DEV_SKIP_ACCESS)) return { ok: true, email: "open@local" };
  const team = (env.ACCESS_TEAM_DOMAIN ?? "").trim().replace(/^https?:\/\//, "").replace(/\/$/, "");
  const aud = (env.ACCESS_AUD ?? "").trim();
  const allowed = (env.ALLOWED_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!team || !aud || allowed.length === 0) return { ok: false, reason: "not_configured" };

  const token = req.headers.get("Cf-Access-Jwt-Assertion");
  if (!token) return { ok: false, reason: "no_token" };
  const parts = token.split(".");
  if (parts.length !== 3) return { ok: false, reason: "bad_token" };

  const f = deps.fetch ?? ((...a) => fetch(...a));
  const now = (deps.now ?? Date.now)();
  let header: any, payload: any;
  try {
    header = b64urlJson(parts[0]);
    payload = b64urlJson(parts[1]);
  } catch {
    return { ok: false, reason: "bad_token" };
  }
  if (header.alg !== "RS256") return { ok: false, reason: "bad_alg" };

  let keys = await getKeys(team, f, now);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    keys = await getKeys(team, f, now, true);
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) return { ok: false, reason: "unknown_key" };

  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    b64urlBytes(parts[2]),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  );
  if (!valid) return { ok: false, reason: "bad_signature" };

  const sec = Math.floor(now / 1000);
  if (typeof payload.exp !== "number" || payload.exp < sec) return { ok: false, reason: "expired" };
  if (typeof payload.nbf === "number" && payload.nbf > sec + 60) return { ok: false, reason: "not_yet" };
  if (payload.iss !== `https://${team}`) return { ok: false, reason: "bad_issuer" };
  const auds: string[] = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!auds.includes(aud)) return { ok: false, reason: "bad_audience" };
  const email = String(payload.email ?? "").toLowerCase();
  if (!allowed.includes(email)) return { ok: false, reason: "not_allowed" };
  return { ok: true, email };
}
