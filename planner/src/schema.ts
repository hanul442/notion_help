// 노션 DB와 화면 데이터를 잇는 지도예요.
// 인터뷰 뒤 DB 속성이 바뀌면 이 파일만 고치면 돼요. 속성 이름은 노션에 쓰인 small caps 글자 그대로예요.
// 지금 값은 2026-12-25 기준 노션 라이프 OS를 그대로 옮긴 임시 값이에요.

export const NOTION_VERSION = "2025-09-03";
export { TIME_ZONE } from "../shared/dates";

/** 메모 분류 기본 모델 (여러 나라 말을 잘하는 모델). wrangler 변수 AI_MODEL 로 바꿀 수 있어요. */
export const DEFAULT_AI_MODEL = "@cf/google/gemma-3-12b-it";

export const DS = {
  area: "432a6db0-0390-8093-bf3c-000b62c16064",
  folder: "435a6db0-0390-8071-97d9-000b3f203ee6",
  tasks: "432a6db0-0390-80ed-9103-000b4b6a26be",
  review: "437a6db0-0390-81b2-9f6a-000b05a17e88",
  memo: "435a6db0-0390-804a-9a6a-000bb7201fbb",
  content: "438a6db0-0390-813b-ad09-000bd790d96f",
} as const;

export const P = {
  area: { name: "ɴᴀᴍᴇ" },
  folder: {
    name: "ɴᴀᴍᴇ",
    goal: "ɢᴏᴀʟ",
    area: "ᴀʀᴇᴀ",
    upper: "ᴜᴘᴘᴇʀ ꜰᴏʟᴅᴇʀ",
    start: "ꜱᴛᴀʀᴛ ᴅᴀᴛᴇ",
    end: "ᴇɴᴅ ᴅᴀᴛᴇ",
    habits: "ʜᴀʙɪᴛꜱ",
  },
  tasks: {
    name: "ɴᴀᴍᴇ",
    now: "ɴᴏᴡ",
    deadline: "ᴅᴇᴀᴅʟɪɴᴇ",
    completedAt: "ᴄᴏᴍᴘʟᴇᴛᴇᴅ ᴀᴛ",
    size: "ꜱɪᴢᴇ",
    folder: "ꜰᴏʟᴅᴇʀ",
    area: "ᴀʀᴇᴀ",
    upper: "ᴜᴘᴘᴇʀ ᴛᴀꜱᴋ",
    /** 새로 더하는 칸: 보관함·할 일·진행 중·막힘·완료·취소 */
    state: "ꜱᴛᴀᴛᴇ",
    /** 새로 더하는 칸: 처음 잡은 마감 (연기 계산용) */
    firstDeadline: "ꜰɪʀꜱᴛ ᴅᴇᴀᴅʟɪɴᴇ",
  },
  memo: {
    name: "이름",
    type: "ᴛʏᴘᴇ",
    folder: "ꜰᴏʟᴅᴇʀ",
    done: "ᴅᴏɴᴇ",
  },
  content: {
    stage: "ꜱᴛᴀɢᴇ",
    upload: "ᴜᴘʟᴏᴀᴅ",
    area: "ᴀʀᴇᴀ",
  },
  review: {
    name: "ɴᴀᴍᴇ",
    period: "ᴘᴇʀɪᴏᴅ",
    date: "ᴅᴀᴛᴇ",
    keep: "ᴋᴇᴇᴘ",
    problem: "ᴘʀᴏʙʟᴇᴍ",
    try: "ᴛʀʏ",
    highlight: "ʜɪɢʜʟɪɢʜᴛ",
    score: "ꜱᴄᴏʀᴇ",
    done: "ᴅᴏɴᴇ",
    tier: "ᴛɪᴇʀ",
    energy: "ᴇɴᴇʀɢʏ",
    upper: "ᴜᴘᴘᴇʀ ʀᴇᴠɪᴇᴡ",
  },
} as const;

export const PERIOD_DAY = "ᴅᴀʏ";
/** 노션 ᴘᴇʀɪᴏᴅ 값 → 화면 이름 */
export const PERIOD_KIND = { "ᴡᴇᴇᴋ": "week", "ᴍᴏɴᴛʜ": "month", "ǫᴜᴀʀᴛᴇʀ": "quarter", "ʏᴇᴀʀ": "year" } as const;
/** 매일 회고 템플릿 (review-sync 와 같은 것) */
export const DAY_TEMPLATE = "438a6db0-0390-816b-aa85-ed1c08e3ee1b";
/** 이번 묶음에 넣는 주·달·분기·년 회고 기간 */
export const PERIOD_REVIEW_DAYS = 370;

/** ᴄᴏɴᴛᴇɴᴛ 의 ꜱᴛᴀɢᴇ 중 티어 점수에 들어가는 값 */
export const UPLOAD_DONE = "업로드 완료";

/** 화면 키 → 매일 회고의 습관 체크 속성 */
export const HABITS = {
  water: "ᴡᴀᴛᴇʀ",
  read: "ʀᴇᴀᴅ",
  longform: "ʟᴏɴɢꜰᴏʀᴍ",
  english: "ᴇɴɢʟɪꜱʜ",
  workout: "ᴡᴏʀᴋᴏᴜᴛ",
} as const;
export type HabitKey = keyof typeof HABITS;

/** 습관 체크 → 노션 습관 폴더(ʜᴀʙɪᴛꜱ 켜짐). 체크하면 그 폴더에 완료 할 일이 하나 생겨서
 * 노션 ᴀʀᴇᴀ ꜱᴄᴏʀᴇ 수식이 7개마다 30점을 줘요 (2026-12-26 한서님이 정한 분야). */
export const HABIT_FOLDERS: Record<HabitKey, string> = {
  water: "442a6db0-0390-8199-9dd3-cb5cb7a75f6e", // ᴡᴀᴛᴇʀ ᴅᴀɪʟʏ · ʙᴏᴅʏ
  read: "442a6db0-0390-815c-977d-e0259f9178d3", // ʀᴇᴀᴅ ᴅᴀɪʟʏ · ᴀᴄᴀᴅᴇᴍɪᴄ
  longform: "442a6db0-0390-813e-a3f1-e3c823c8beb0", // ʟᴏɴɢꜰᴏʀᴍ ᴅᴀɪʟʏ · ᴄʀᴇᴀᴛɪᴠᴇ
  english: "442a6db0-0390-817d-86f4-cbcb48d50e7d", // ᴇɴɢʟɪꜱʜ ᴅᴀɪʟʏ · ᴀᴄᴀᴅᴇᴍɪᴄ
  workout: "438a6db0-0390-8197-9505-d7e5071f0822", // ᴡᴏʀᴋᴏᴜᴛ 3x ᴀ ᴡᴇᴇᴋ · ʙᴏᴅʏ
};

/** 붙여넣기로 들어온 메모의 ᴛʏᴘᴇ */
export const CAPTURE_MEMO_TYPE = "아이디어";

/** 이번 묶음에 넣는 매일 회고 기간 */
export const DAY_REVIEW_DAYS = 365;
/** 이번 묶음에 넣는 메모 (정리 안 끝난 것만, 최근 순) */
export const MEMO_LIMIT = 60;

export const SIZE: Record<string, "xs" | "s" | "m" | "l" | "xl"> = {
  "xꜱ": "xs",
  "ꜱ": "s",
  "ᴍ": "m",
  "ʟ": "l",
  "xʟ": "xl",
};
export const NOTION_SIZE: Record<string, string> = Object.fromEntries(Object.entries(SIZE).map(([k, v]) => [v, k]));
