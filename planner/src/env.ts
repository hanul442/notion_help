export interface Env {
  CACHE: KVNamespace;
  ASSETS?: Fetcher;
  NOTION_TOKEN: string;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
  ALLOWED_EMAILS: string;
  /** 로컬 개발(.dev.vars)에서만 "1". 배포 환경에는 두지 않아요. */
  DEV_SKIP_ACCESS?: string;
}
