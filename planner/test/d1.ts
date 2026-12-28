// 테스트용 D1: Node 내장 SQLite 위에 D1이 쓰는 만큼만 흉내 내요.
import { DatabaseSync } from "node:sqlite";

export function fakeD1(): D1Database & { raw: DatabaseSync } {
  const raw = new DatabaseSync(":memory:");
  const plain = (r: any) => (r ? { ...r } : r);
  const make = (sql: string, params: any[] = []): any => ({
    bind: (...p: any[]) => make(sql, p),
    async first(col?: string) {
      const r = plain(raw.prepare(sql).get(...params));
      return r ? (col ? r[col] : r) : null;
    },
    async all() {
      return { results: raw.prepare(sql).all(...params).map(plain), success: true, meta: {} };
    },
    async run() {
      const info = raw.prepare(sql).run(...params);
      return { results: [], success: true, meta: { changes: Number(info.changes) } };
    },
    exec() {
      const s = raw.prepare(sql);
      if (s.columns().length) return { results: s.all(...params).map(plain), success: true, meta: {} };
      s.run(...params);
      return { results: [], success: true, meta: {} };
    },
  });
  return {
    raw,
    prepare: (sql: string) => make(sql),
    async batch(stmts: any[]) {
      raw.exec("BEGIN");
      try {
        const out = stmts.map((s) => s.exec());
        raw.exec("COMMIT");
        return out;
      } catch (e) {
        raw.exec("ROLLBACK");
        throw e;
      }
    },
    async exec(q: string) {
      raw.exec(q);
      return { count: 0, duration: 0 };
    },
  } as any;
}
