import { test } from "node:test";
import assert from "node:assert/strict";
import { baselineFor, parseTierText, seasonOf, tierIndex, tierSegments } from "../src/tier.ts";

test("티어 구간은 노션 수식과 같아요", () => {
  assert.equal(tierIndex(0), 0);
  assert.equal(tierIndex(99), 0);
  assert.equal(tierIndex(100), 1);
  assert.equal(tierIndex(450), 3);
  assert.equal(tierIndex(1399), 5);
  assert.equal(tierIndex(5000), 6);
});

test("시즌은 분기", () => {
  assert.equal(seasonOf("2026-12-16"), "2026 Q4");
  assert.equal(seasonOf("2027-01-01"), "2027 Q1");
});

test("기록 글자를 만들고 다시 읽어요", () => {
  const segs = tierSegments(
    "2026 Q4",
    [
      { name: "ᴡᴏʀᴋ", score: 520 },
      { name: "ʙᴏᴅʏ", score: 1200 },
      { name: "ᴘᴇᴏᴘʟᴇ", score: 0 },
    ],
    new Map([
      ["ᴡᴏʀᴋ", 440],
      ["ʙᴏᴅʏ", 1200],
    ]),
  );
  const text = segs.map((s) => s.text).join("");
  assert.equal(
    text,
    "2026 Q4 시즌 · 합계 1,720점 +80\nʙᴏᴅʏ ᴅɪᴀᴍᴏɴᴅ 1,200 · ᴡᴏʀᴋ ɢᴏʟᴅ 520 +80 ▲ · ᴘᴇᴏᴘʟᴇ ɪʀᴏɴ 0",
  );
  assert.deepEqual(
    [...parseTierText(text)],
    [
      ["ʙᴏᴅʏ", 1200],
      ["ᴡᴏʀᴋ", 520],
      ["ᴘᴇᴏᴘʟᴇ", 0],
    ],
  );
});

test("기준 점수를 모르면 증가분을 안 써요", () => {
  const text = tierSegments("2026 Q4", [{ name: "ᴡᴏʀᴋ", score: 30 }], null)
    .map((s) => s.text)
    .join("");
  assert.equal(text, "2026 Q4 시즌 · 합계 30점\nᴡᴏʀᴋ ɪʀᴏɴ 30");
});

test("기준 점수: 같은 시즌이면 지난 기록, 시즌이 바뀌면 0", () => {
  const prev = "2026 Q4 시즌 · 합계 100점\nᴡᴏʀᴋ ʙʀᴏɴᴢᴇ 100";
  assert.deepEqual([...baselineFor("2026-12-14", "2026-12-16", "2026-12-13", prev)!], [["ᴡᴏʀᴋ", 100]]);
  assert.equal(baselineFor("2026-12-14", "2026-12-16", "2026-12-13", null), null);
  assert.equal(baselineFor("2026-10-01", "2026-12-16", "2026-09-30", prev)!.size, 0); // 분기 회고
  assert.equal(baselineFor("2026-12-28", "2027-01-02", "2026-12-27", prev)!.size, 0); // 주 중간에 새 시즌
});
