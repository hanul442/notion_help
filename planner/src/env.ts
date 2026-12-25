export interface AiBinding {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

export interface Env {
  CACHE: KVNamespace;
  ASSETS?: Fetcher;
  /** Cloudflare Workers AI (무료 한도 안에서 메모 분류) */
  AI?: AiBinding;
  /** 분류에 쓸 Workers AI 모델. 비우면 schema.ts 의 기본값 */
  AI_MODEL?: string;
  NOTION_TOKEN: string;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
  ALLOWED_EMAILS: string;
  /** 로컬 개발(.dev.vars)에서만 "1". 배포 환경에는 두지 않아요. */
  DEV_SKIP_ACCESS?: string;
}
