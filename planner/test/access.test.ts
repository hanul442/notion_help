import { beforeEach, describe, expect, it } from "vitest";
import { resetAccessCache, verifyAccess } from "../src/access";
import type { Env } from "../src/env";

const TEAM = "hanseo.cloudflareaccess.com";
const AUD = "aud-123";
const b64url = (b: Uint8Array | string) => {
  const bytes = typeof b === "string" ? new TextEncoder().encode(b) : b;
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

async function setup() {
  const pair = (await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const pub = { ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid: "k1" };
  const sign = async (payload: Record<string, unknown>, kid = "k1") => {
    const head = b64url(JSON.stringify({ alg: "RS256", kid }));
    const body = b64url(JSON.stringify(payload));
    const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, new TextEncoder().encode(`${head}.${body}`));
    return `${head}.${body}.${b64url(new Uint8Array(sig))}`;
  };
  const fetchCerts = (async () => new Response(JSON.stringify({ keys: [pub] }))) as any;
  return { sign, fetchCerts };
}

const env = (o: Partial<Env> = {}): Env =>
  ({ ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ALLOWED_EMAILS: "me@example.com", NOTION_TOKEN: "", CACHE: {} as any, ...o }) as Env;
const NOW = 1_800_000_000_000;
const good = { iss: `https://${TEAM}`, aud: [AUD], email: "me@example.com", exp: NOW / 1000 + 600 };
const req = (token?: string) => new Request("https://x.workers.dev/api/health", { headers: token ? { "Cf-Access-Jwt-Assertion": token } : {} });

describe("Access 로그인 표 확인", () => {
  let s: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => {
    resetAccessCache();
    s = await setup();
  });
  const check = (token: string | undefined, e = env()) => verifyAccess(req(token), e, { fetch: s.fetchCerts, now: () => NOW });

  it("맞는 표면 들여보내요", async () => {
    expect(await check(await s.sign(good))).toEqual({ ok: true, email: "me@example.com" });
  });
  it("설정이 비어 있으면 모두 막아요", async () => {
    expect((await check(await s.sign(good), env({ ACCESS_AUD: "" }))).reason).toBe("not_configured");
  });
  it("표가 없으면 막아요", async () => {
    expect((await check(undefined)).reason).toBe("no_token");
  });
  it("다른 앱 표, 다른 메일, 만료된 표는 막아요", async () => {
    expect((await check(await s.sign({ ...good, aud: ["other"] }))).reason).toBe("bad_audience");
    expect((await check(await s.sign({ ...good, email: "someone@else.com" }))).reason).toBe("not_allowed");
    expect((await check(await s.sign({ ...good, exp: NOW / 1000 - 1 }))).reason).toBe("expired");
    expect((await check(await s.sign({ ...good, iss: "https://evil.cloudflareaccess.com" }))).reason).toBe("bad_issuer");
  });
  it("위조된 서명은 막아요", async () => {
    const t = await s.sign(good);
    const [h, , sig] = t.split(".");
    const forged = `${h}.${b64url(JSON.stringify({ ...good, email: "me@example.com", exp: good.exp + 99999 }))}.${sig}`;
    expect((await check(forged)).reason).toBe("bad_signature");
  });
});

import { skipAccess } from "../src/access";
describe("열어 두기 스위치", () => {
  it("대시보드에 넣은 값이 조금 달라도 켜져요", () => {
    for (const v of ["1", " 1", "1\n", '"1"', "'1'", "true", "TRUE", "on"]) expect(skipAccess(v)).toBe(true);
    for (const v of [undefined, "", "0", "false", "no", "2"]) expect(skipAccess(v)).toBe(false);
  });
});

describe("wrangler 설정의 OPEN_ACCESS", () => {
  it("OPEN_ACCESS=1 이면 잠금 설정이 비어 있어도 열려요", async () => {
    const e = { ...env(), ACCESS_TEAM_DOMAIN: "", ACCESS_AUD: "", ALLOWED_EMAILS: "", OPEN_ACCESS: "1" } as Env;
    expect((await verifyAccess(req(), e)).ok).toBe(true);
  });
  it("OPEN_ACCESS 가 없으면 예전처럼 막혀요", async () => {
    const e = { ...env(), ACCESS_TEAM_DOMAIN: "", ACCESS_AUD: "", ALLOWED_EMAILS: "" } as Env;
    expect(await verifyAccess(req(), e)).toEqual({ ok: false, reason: "not_configured" });
  });
});
