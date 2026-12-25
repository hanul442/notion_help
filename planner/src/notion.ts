import { NOTION_VERSION } from "./schema";

/**
 * 노션 API 호출기. 노션은 통합 하나에 평균 초당 3번까지만 받아요.
 * - 같은 Worker 안의 호출은 줄을 세워 350ms 간격으로 보내요.
 * - 그래도 429가 오면 Retry-After 만큼 쉬고 다시 보내요. 5xx도 잠깐 쉬고 다시 해요.
 */
export interface NotionOptions {
  token: string;
  fetch?: typeof fetch;
  minGapMs?: number;
  maxRetries?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export class NotionError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export class Notion {
  private chain: Promise<unknown> = Promise.resolve();
  private last = 0;
  private readonly f: typeof fetch;
  private readonly gap: number;
  private readonly retries: number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => number;
  /** 이 Worker 실행 동안 보낸 요청 수 (테스트·로그용) */
  calls = 0;

  constructor(private opts: NotionOptions) {
    this.f = opts.fetch ?? ((...a) => fetch(...a));
    this.gap = opts.minGapMs ?? 350;
    this.retries = opts.maxRetries ?? 4;
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.now = opts.now ?? (() => Date.now());
  }

  request<T = any>(method: string, path: string, body?: unknown): Promise<T> {
    const run = async (): Promise<T> => {
      for (let attempt = 0; ; attempt++) {
        const wait = this.last + this.gap - this.now();
        if (wait > 0) await this.sleep(wait);
        this.last = this.now();
        this.calls++;
        const res = await this.f(`https://api.notion.com/v1${path}`, {
          method,
          headers: {
            Authorization: `Bearer ${this.opts.token}`,
            "Notion-Version": NOTION_VERSION,
            "Content-Type": "application/json",
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        if (res.ok) return (await res.json()) as T;
        const retryable = res.status === 429 || res.status >= 500;
        if (retryable && attempt < this.retries) {
          const after = Number(res.headers.get("Retry-After"));
          await this.sleep(Number.isFinite(after) && after > 0 ? after * 1000 : 500 * 2 ** attempt);
          continue;
        }
        let code = "unknown";
        let message = `노션 요청 실패 (${res.status})`;
        try {
          const j: any = await res.json();
          code = j.code ?? code;
          message = j.message ?? message;
        } catch {}
        throw new NotionError(res.status, code, message);
      }
    };
    const p = this.chain.then(run, run);
    this.chain = p.catch(() => undefined);
    return p;
  }

  /** 데이터 소스의 모든 행을 100개씩 끝까지 읽어요. */
  async queryAll(dataSourceId: string, body: Record<string, unknown> = {}): Promise<any[]> {
    const rows: any[] = [];
    let cursor: string | undefined;
    do {
      const res: any = await this.request("POST", `/data_sources/${dataSourceId}/query`, {
        ...body,
        page_size: 100,
        ...(cursor ? { start_cursor: cursor } : {}),
      });
      rows.push(...res.results);
      cursor = res.has_more ? res.next_cursor : undefined;
    } while (cursor);
    return rows;
  }

  updatePage(pageId: string, properties: Record<string, unknown>) {
    return this.request("PATCH", `/pages/${pageId}`, { properties });
  }

  createPage(dataSourceId: string, properties: Record<string, unknown>) {
    return this.request("POST", "/pages", { parent: { type: "data_source_id", data_source_id: dataSourceId }, properties });
  }
}
