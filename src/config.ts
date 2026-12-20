// 노션 라이프 OS ID와 속성 이름. 속성 이름은 노션에 쓰인 small caps 글자 그대로예요.
export const DS = {
  tasks: "432a6db0-0390-80ed-9103-000b4b6a26be",
  folder: "435a6db0-0390-8071-97d9-000b3f203ee6",
  review: "437a6db0-0390-81b2-9f6a-000b05a17e88",
  area: "432a6db0-0390-8093-bf3c-000b62c16064",
} as const;

export const P = {
  tasks: {
    completedAt: "ᴄᴏᴍᴘʟᴇᴛᴇᴅ ᴀᴛ",
    deadline: "ᴅᴇᴀᴅʟɪɴᴇ",
    folder: "ꜰᴏʟᴅᴇʀ",
  },
  folder: {
    upper: "ᴜᴘᴘᴇʀ ꜰᴏʟᴅᴇʀ",
    habits: "ʜᴀʙɪᴛꜱ",
  },
  review: {
    name: "ɴᴀᴍᴇ",
    period: "ᴘᴇʀɪᴏᴅ",
    date: "ᴅᴀᴛᴇ",
    tasks: "ᴛᴀꜱᴋꜱ",
    folder: "ꜰᴏʟᴅᴇʀ",
    upper: "ᴜᴘᴘᴇʀ ʀᴇᴠɪᴇᴡ",
    planned: "ᴘʟᴀɴɴᴇᴅ",
    tier: "ᴛɪᴇʀ",
  },
  area: {
    name: "ɴᴀᴍᴇ",
    score: "ꜱᴄᴏʀᴇ",
  },
} as const;

export const PERIOD = { year: "ʏᴇᴀʀ", quarter: "ǫᴜᴀʀᴛᴇʀ", month: "ᴍᴏɴᴛʜ", week: "ᴡᴇᴇᴋ", day: "ᴅᴀʏ" } as const;

/** ʀᴇᴠɪᴇᴡ DB 템플릿. 새 회고 페이지는 이 템플릿으로 만들어요. */
export const TEMPLATE = {
  year: "438a6db0-0390-81df-a9e4-f43bfe1747d6",
  quarter: "438a6db0-0390-814b-9e6c-f66b2462e13c",
  month: "438a6db0-0390-819c-9634-dcf2c2188dbd",
  week: "438a6db0-0390-81e0-974e-c2c1472f1634",
  day: "438a6db0-0390-816b-aa85-ed1c08e3ee1b",
} as const;

/** 지난 주 회고 페이지는 이 기간 안의 주만 새로 만들어요. */
export const WEEK_LOOKBACK_DAYS = 35;

export const TIME_ZONE = "Asia/Seoul";

export const BOOKS = {
  ds: "437a6db0-0390-8142-a4de-000bedb2fe75",
  p: {
    name: "ɴᴀᴍᴇ",
    status: "ꜱᴛᴀᴛᴜꜱ",
    isbn: "ɪꜱʙɴ",
    author: "ᴀᴜᴛʜᴏʀ",
    publisher: "ᴘᴜʙʟɪꜱʜᴇʀ",
    pubDate: "ᴘᴜʙ ᴅᴀᴛᴇ",
    genre: "ɢᴇɴʀᴇ",
    pages: "ᴘᴀɢᴇꜱ",
    cover: "ᴄᴏᴠᴇʀ",
    link: "ʟɪɴᴋ",
    rating: "ʀᴀᴛɪɴɢ",
    finished: "ꜰɪɴɪꜱʜᴇᴅ",
    spine: "ꜱᴘɪɴᴇ",
    fetched: "ꜰᴇᴛᴄʜᴇᴅ",
  },
} as const;
