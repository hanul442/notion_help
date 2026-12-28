export interface AiBinding {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

export interface Env {
  /** Cloudflare D1 (hangeoreum-db). 할 일·폴더·회고가 모두 여기 있어요. */
  DB: D1Database;
  ASSETS?: Fetcher;
  /** Cloudflare Workers AI (무료 한도 안에서 메모 분류) */
  AI?: AiBinding;
  /** 분류에 쓸 Workers AI 모델. 비우면 schema.ts 의 기본값 */
  AI_MODEL?: string;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
  ALLOWED_EMAILS: string;
  /** 로컬 개발(.dev.vars)에서만 "1". 배포 환경에는 두지 않아요. */
  DEV_SKIP_ACCESS?: string;
  /** wrangler.jsonc 의 vars 로 넣는 열어 두기 스위치 ("1"이면 잠금 없이 열려요). 배포할 때마다 같이 올라가서 대시보드에서 지워질 일이 없어요. */
  OPEN_ACCESS?: string;
}
