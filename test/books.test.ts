import { test } from "node:test";
import assert from "node:assert/strict";
import { genreFrom, normalizeIsbn, parseAladin, spineColor, toBookInfo } from "../src/books-lib.ts";

const sample = `{"version":"20131101","item":[{"title":"채식주의자 - 2024 노벨문학상 수상작가","author":"한강 (지은이)","pubDate":"2022-03-28","isbn13":"9788936434595","cover":"https://image.aladin.co.kr/product/29137/2/coversum/8936434594_2.jpg","link":"https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=291372254","publisher":"창비","categoryName":"국내도서>소설/시/희곡>한국소설>2000년대 이후 한국소설","subInfo":{"itemPage":248}}]};`;

test("알라딘 응답 정리", () => {
  const [item] = parseAladin(sample);
  const info = toBookInfo(item);
  assert.equal(info.title, "채식주의자");
  assert.equal(info.author, "한강");
  assert.equal(info.genre, "소설/시/희곡");
  assert.equal(info.pages, 248);
  assert.match(info.cover, /cover500/);
});

test("알라딘 오류는 예외로", () => {
  assert.throws(() => parseAladin('{"errorCode":10,"errorMessage":"잘못된 키"}'), /잘못된 키/);
});

test("기타 도우미", () => {
  assert.equal(normalizeIsbn("978-89-364-3459-5"), "9788936434595");
  assert.equal(genreFrom("국내도서"), "국내도서");
  assert.equal(spineColor("같은 제목"), spineColor("같은 제목"));
  assert.match(spineColor("아무 책"), /^#[0-9A-F]{6}$/);
});
