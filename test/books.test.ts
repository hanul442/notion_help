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

import { fromGoogle, fromKakao, kakaoCover, mergeInfo, pickIsbn13 } from "../src/books-lib.ts";

const kakaoDoc = {
  title: "채식주의자",
  url: "https://search.daum.net/search?w=bookpage&bookId=1",
  isbn: "8936434594 9788936434595",
  datetime: "2022-03-28T00:00:00.000+09:00",
  authors: ["한강"],
  publisher: "창비",
  thumbnail: "https://search1.kakaocdn.net/thumb/R120x174.q85/?fname=http%3A%2F%2Ft1.daumcdn.net%2Flbook%2Fimage%2F5925143%3Ftimestamp%3D20231101",
};

test("카카오 응답 정리", () => {
  const info = fromKakao(kakaoDoc);
  assert.equal(info.isbn13, "9788936434595");
  assert.equal(info.pubDate, "2022-03-28");
  assert.equal(info.author, "한강");
  assert.equal(info.cover, "https://t1.daumcdn.net/lbook/image/5925143?timestamp=20231101");
  assert.equal(pickIsbn13(" 8936434594"), "8936434594");
  assert.equal(kakaoCover(""), "");
});

test("구글 북스로 빈 칸 채우기", () => {
  const g = fromGoogle({
    volumeInfo: {
      title: "채식주의자",
      publishedDate: "2022",
      industryIdentifiers: [{ type: "ISBN_13", identifier: "9788936434595" }],
      pageCount: 248,
      categories: ["Fiction"],
      imageLinks: { thumbnail: "http://books.google.com/x?id=1&edge=curl" },
    },
  });
  assert.equal(g.pubDate, "2022-01-01");
  assert.equal(g.cover, "https://books.google.com/x?id=1");
  const m = mergeInfo(fromKakao(kakaoDoc), g);
  assert.equal(m.pages, 248);
  assert.equal(m.genre, "Fiction");
  assert.equal(m.publisher, "창비");
});

import { addCodeKdc, fromNlk, kdcGenre, nlkPages } from "../src/books-lib.ts";

test("국립중앙도서관 쪽수 읽기", () => {
  assert.equal(nlkPages("304"), 304);
  assert.equal(nlkPages("304 p."), 304);
  assert.equal(nlkPages("xii, 304p"), 304);
  assert.equal(nlkPages(""), null);
  assert.equal(nlkPages(undefined), null);
});

test("KDC → 장르", () => {
  assert.equal(kdcGenre("813.7"), "소설");
  assert.equal(kdcGenre("814.6"), "에세이");
  assert.equal(kdcGenre("811"), "시");
  assert.equal(kdcGenre("325.04"), "사회과학");
  assert.equal(kdcGenre("8"), "문학");
  assert.equal(kdcGenre(""), null);
  assert.equal(addCodeKdc("03810"), "810");
  assert.equal(kdcGenre(addCodeKdc("13320")!), "사회과학");
});

test("국립중앙도서관 응답 정리", () => {
  const info = fromNlk({
    TITLE: "예시 책 - 부제",
    AUTHOR: "홍길동 지음",
    PUBLISHER: "어느출판사",
    EA_ISBN: "9788901299365",
    PAGE: "412 p.",
    KDC: "",
    EA_ADD_CODE: "03320",
    TITLE_URL: "http://cover.nl.go.kr/a.jpg",
    REAL_PUBLISH_DATE: "20251020",
  });
  assert.equal(info.pages, 412);
  assert.equal(info.genre, "사회과학");
  assert.equal(info.author, "홍길동");
  assert.equal(info.pubDate, "2025-10-20");
  assert.equal(info.cover, "https://cover.nl.go.kr/a.jpg");
});
