// 노션 라이프 OS ID와 속성 이름. 속성 이름은 노션에 쓰인 small caps 글자 그대로예요.
export const DS = {
  tasks: "432a6db0-0390-80ed-9103-000b4b6a26be",
  folder: "435a6db0-0390-8071-97d9-000b3f203ee6",
  review: "437a6db0-0390-81b2-9f6a-000b05a17e88",
} as const;

export const P = {
  tasks: {
    completedAt: "ᴄᴏᴍᴘʟᴇᴛᴇᴅ ᴀᴛ",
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
  },
} as const;

export const PERIOD = { year: "ʏᴇᴀʀ", quarter: "ǫᴜᴀʀᴛᴇʀ", month: "ᴍᴏɴᴛʜ" } as const;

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
