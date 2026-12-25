// 노션 DB와 화면 데이터를 잇는 지도예요.
// 인터뷰 뒤 DB 속성이 바뀌면 이 파일만 고치면 돼요. 속성 이름은 노션에 쓰인 small caps 글자 그대로예요.
// 지금 값은 2026-12-25 기준 노션 라이프 OS를 그대로 옮긴 임시 값이에요.

export const NOTION_VERSION = "2025-09-03";
export const TIME_ZONE = "Asia/Seoul";

export const DS = {
  area: "432a6db0-0390-8093-bf3c-000b62c16064",
  folder: "435a6db0-0390-8071-97d9-000b3f203ee6",
  tasks: "432a6db0-0390-80ed-9103-000b4b6a26be",
  review: "437a6db0-0390-81b2-9f6a-000b05a17e88",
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
  },
  review: {
    name: "ɴᴀᴍᴇ",
    period: "ᴘᴇʀɪᴏᴅ",
    date: "ᴅᴀᴛᴇ",
    keep: "ᴋᴇᴇᴘ",
    problem: "ᴘʀᴏʙʟᴇᴍ",
    try: "ᴛʀʏ",
  },
} as const;

export const PERIOD_DAY = "ᴅᴀʏ";

/** 화면 키 → 매일 회고의 습관 체크 속성 */
export const HABITS = {
  water: "ᴡᴀᴛᴇʀ",
  read: "ʀᴇᴀᴅ",
  longform: "ʟᴏɴɢꜰᴏʀᴍ",
  english: "ᴇɴɢʟɪꜱʜ",
  workout: "ᴡᴏʀᴋᴏᴜᴛ",
} as const;
export type HabitKey = keyof typeof HABITS;

export const SIZE: Record<string, "xs" | "s" | "m" | "l" | "xl"> = {
  "xꜱ": "xs",
  "ꜱ": "s",
  "ᴍ": "m",
  "ʟ": "l",
  "xʟ": "xl",
};
export const SIZE_LABEL: Record<string, string> = Object.fromEntries(Object.entries(SIZE).map(([k, v]) => [v, k]));
