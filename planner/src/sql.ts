// D1 표 만들기. Worker가 처음 요청을 받을 때 한 번 돌려서, 대시보드에서 SQL을 따로 넣지 않아도 돼요.
// 날짜는 모두 서울 기준 'YYYY-MM-DD' 글자, 참/거짓은 0·1 이에요.
// 표를 바꿀 땐 이 목록 끝에 덧붙여요 (CREATE ... IF NOT EXISTS 라서 이미 있는 표는 그대로예요).
export const SCHEMA: string[] = [
  "CREATE TABLE IF NOT EXISTS areas ( id TEXT PRIMARY KEY, name TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0 )",
  "CREATE TABLE IF NOT EXISTS folders ( id TEXT PRIMARY KEY, name TEXT NOT NULL, goal TEXT NOT NULL DEFAULT '', area_id TEXT, parent_id TEXT, start_date TEXT, end_date TEXT, habits INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL )",
  "CREATE TABLE IF NOT EXISTS tasks ( id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, state TEXT, now INTEGER NOT NULL DEFAULT 0, deadline TEXT, first_deadline TEXT, completed_at TEXT, size TEXT, folder_id TEXT, area_id TEXT, parent_id TEXT )",
  "CREATE INDEX IF NOT EXISTS tasks_folder ON tasks (folder_id)",
  "CREATE INDEX IF NOT EXISTS tasks_completed ON tasks (completed_at)",
  "CREATE TABLE IF NOT EXISTS memos ( id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT, created_at TEXT NOT NULL, folder_id TEXT, done INTEGER NOT NULL DEFAULT 0 )",
  "CREATE TABLE IF NOT EXISTS days ( date TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE, keep TEXT NOT NULL DEFAULT '', problem TEXT NOT NULL DEFAULT '', try TEXT NOT NULL DEFAULT '', water INTEGER NOT NULL DEFAULT 0, read INTEGER NOT NULL DEFAULT 0, longform INTEGER NOT NULL DEFAULT 0, english INTEGER NOT NULL DEFAULT 0, workout INTEGER NOT NULL DEFAULT 0, energy TEXT )",
  "CREATE TABLE IF NOT EXISTS periods ( id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL, keep TEXT NOT NULL DEFAULT '', problem TEXT NOT NULL DEFAULT '', try TEXT NOT NULL DEFAULT '', highlight TEXT NOT NULL DEFAULT '', score INTEGER, done INTEGER NOT NULL DEFAULT 0, tier TEXT NOT NULL DEFAULT '', UNIQUE (kind, start_date) )",
  "CREATE TABLE IF NOT EXISTS uploads ( id TEXT PRIMARY KEY, date TEXT NOT NULL, area_ids TEXT NOT NULL DEFAULT '[]' )",
  "CREATE TABLE IF NOT EXISTS history ( date TEXT PRIMARY KEY, data TEXT NOT NULL )",
  // 25분 집중 타이머 기록 (2026-12-28)
  "CREATE TABLE IF NOT EXISTS focus ( id TEXT PRIMARY KEY, task_id TEXT, date TEXT NOT NULL, minutes INTEGER NOT NULL )",
  "CREATE INDEX IF NOT EXISTS focus_date ON focus (date)",
  // 휴지통: 지운 폴더·할 일 줄을 그대로 30일 보관해요 (2026-12-29). data 는 되살릴 때 쓰는 원래 줄 묶음(JSON)이에요.
  "CREATE TABLE IF NOT EXISTS trash ( id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', deleted_at TEXT NOT NULL, tasks INTEGER NOT NULL DEFAULT 0, folders INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL )",
];

let ready: Promise<void> | null = null;

/** 이 Worker 안에서 한 번만 표를 확인해요. 실패하면 다음 요청 때 다시 해요. */
export function ensureSchema(db: D1Database): Promise<void> {
  if (!ready) {
    ready = db
      .batch(SCHEMA.map((s) => db.prepare(s)))
      .then(() => undefined)
      .catch((e) => {
        ready = null;
        throw e;
      });
  }
  return ready;
}

/** 테스트에서 새 DB를 쓸 때 다시 확인하게 해요. */
export const resetSchemaCache = () => {
  ready = null;
};
