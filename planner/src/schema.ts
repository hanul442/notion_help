// 플래너 데이터 규칙 (2026-12-27부터 노션 대신 Cloudflare D1에 저장해요).
export { TIME_ZONE } from "../shared/dates";
import type { HabitKey } from "../shared/types";

/** 메모 분류 기본 모델 (여러 나라 말을 잘하는 모델). wrangler 변수 AI_MODEL 로 바꿀 수 있어요. */
export const DEFAULT_AI_MODEL = "@cf/google/gemma-3-12b-it";

/** 습관 체크 → 습관 폴더. 체크하면 그 폴더에 끝낸 할 일이 하나 생겨서
 * 시즌 티어가 7개마다 30점을 줘요 (2026-12-26 한서님이 정한 분야). 노션에서 옮겨 온 폴더 id 그대로예요. */
export const HABIT_FOLDERS: Record<HabitKey, string> = {
  water: "442a6db0-0390-8199-9dd3-cb5cb7a75f6e", // ᴡᴀᴛᴇʀ ᴅᴀɪʟʏ · ʙᴏᴅʏ
  read: "442a6db0-0390-815c-977d-e0259f9178d3", // ʀᴇᴀᴅ ᴅᴀɪʟʏ · ᴀᴄᴀᴅᴇᴍɪᴄ
  longform: "442a6db0-0390-813e-a3f1-e3c823c8beb0", // ʟᴏɴɢꜰᴏʀᴍ ᴅᴀɪʟʏ · ᴄʀᴇᴀᴛɪᴠᴇ
  english: "442a6db0-0390-817d-86f4-cbcb48d50e7d", // ᴇɴɢʟɪꜱʜ ᴅᴀɪʟʏ · ᴀᴄᴀᴅᴇᴍɪᴄ
  workout: "438a6db0-0390-8197-9505-d7e5071f0822", // ᴡᴏʀᴋᴏᴜᴛ 3x ᴀ ᴡᴇᴇᴋ · ʙᴏᴅʏ
};

/** 붙여넣기로 들어온 메모의 종류 */
export const CAPTURE_MEMO_TYPE = "아이디어";

/** 화면 묶음에 넣는 기간 */
export const DAY_REVIEW_DAYS = 365;
export const PERIOD_REVIEW_DAYS = 370;
/** 화면 묶음에 넣는 메모 (정리 안 끝난 것만, 최근 순) */
export const MEMO_LIMIT = 60;
/** 하루 기록을 몇 날까지 두는지 */
export const HISTORY_KEEP = 400;
