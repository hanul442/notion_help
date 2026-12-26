// 붙여넣은 메모를 줄마다 나누고, 규칙으로 바로 알 수 있는 건 먼저 정해요.
// 규칙으로 못 정한 줄만 무료 AI에 물어보고, AI가 안 되면 할 일로 보관함에 넣어요.
import type { CaptureItem, Folder } from "./types";

export interface RuleResult {
  text: string;
  kind: "task" | "memo" | null; // null = 규칙으로 못 정함
  folderId: string | null;
}

const norm = (s: string) => s.toLowerCase().replace(/[\s·_\-]/g, "");

export function splitLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .slice(0, 50);
}

export function matchFolder(tag: string, folders: Folder[]): string | null {
  const t = norm(tag);
  if (!t) return null;
  const exact = folders.find((f) => norm(f.name) === t);
  if (exact) return exact.id;
  const part = folders.filter((f) => norm(f.name).includes(t) || t.includes(norm(f.name)));
  return part.length === 1 ? part[0].id : null;
}

const TASK_START = /^(-|•|\[\s?\]|□|☐|ㅁ\s|todo[:\s])/i;
const MEMO_START = /^(\*|>|💡|생각[:\s]|아이디어[:\s]|메모[:\s]|idea[:\s])/i;
const TASK_END = /(하기|할 것|할것|해야 ?함|해야 ?돼|해야 ?됨|사기|보내기|내기|정하기|끝내기|까지)$/;
const MEMO_HINT = /(\?|인 ?듯|같다|좋겠다|생각남|느낌)$/;

export function ruleClassify(line: string, folders: Folder[]): RuleResult {
  let text = line;
  let folderId: string | null = null;
  const tag = text.match(/#([^\s#]+)/);
  if (tag) {
    folderId = matchFolder(tag[1], folders);
    if (folderId) text = text.replace(tag[0], "").replace(/\s{2,}/g, " ").trim();
  }
  let kind: RuleResult["kind"] = null;
  if (TASK_START.test(text)) {
    kind = "task";
    text = text.replace(TASK_START, "").trim();
  } else if (MEMO_START.test(text)) {
    kind = "memo";
    text = text.replace(MEMO_START, "").trim();
  } else if (TASK_END.test(text)) kind = "task";
  else if (MEMO_HINT.test(text)) kind = "memo";
  return { text: text || line, kind, folderId };
}

/** AI 답(JSON 문자열)을 읽어요. 형식이 틀리면 null. */
export function parseAiAnswer(raw: unknown, count: number, folders: Folder[]): ({ kind: "task" | "memo"; folderId: string | null } | null)[] | null {
  let data: unknown = raw;
  if (typeof raw === "string") {
    const m = raw.match(/\[[\s\S]*\]/);
    if (!m) return null;
    try {
      data = JSON.parse(m[0]);
    } catch {
      return null;
    }
  } else if (raw && typeof raw === "object" && !Array.isArray(raw) && Array.isArray((raw as any).items)) {
    data = (raw as any).items;
  }
  if (!Array.isArray(data)) return null;
  const known = new Set(folders.map((f) => f.id));
  const byName = new Map(folders.map((f) => [norm(f.name), f.id]));
  const out: ({ kind: "task" | "memo"; folderId: string | null } | null)[] = Array(count).fill(null);
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    const i = Number((item as any).i);
    if (!Number.isInteger(i) || i < 0 || i >= count) continue;
    const kind = (item as any).kind === "memo" ? "memo" : (item as any).kind === "task" ? "task" : null;
    if (!kind) continue;
    const f = (item as any).folder;
    let folderId: string | null = null;
    if (typeof f === "string") folderId = known.has(f) ? f : byName.get(norm(f)) ?? null;
    out[i] = { kind, folderId };
  }
  return out;
}

export function mergeResults(rules: RuleResult[], ai: ({ kind: "task" | "memo"; folderId: string | null } | null)[] | null): CaptureItem[] {
  return rules.map((r, i) => {
    const a = ai?.[i] ?? null;
    if (r.kind) return { text: r.text, kind: r.kind, folderId: r.folderId ?? a?.folderId ?? null, source: "rule" };
    if (a) return { text: r.text, kind: a.kind, folderId: r.folderId ?? a.folderId, source: "ai" };
    return { text: r.text, kind: "task", folderId: r.folderId, source: "none" };
  });
}
