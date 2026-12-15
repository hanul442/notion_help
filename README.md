# notion-life-os

노션 라이프 OS(ᴀʀᴇᴀ → ꜰᴏʟᴅᴇʀ → ᴛᴀꜱᴋꜱ) 자동화 모음이에요.

## review-sync

매일 자정(KST)에 돌아서 이렇게 해요.

- ᴄᴏᴍᴘʟᴇᴛᴇᴅ ᴀᴛ 가 있는 ᴛᴀꜱᴋꜱ 는 그 날짜가 속한 **달 회고**(예: `2026-12`)의 ᴛᴀꜱᴋꜱ 에 연결
- 끝난 ꜰᴏʟᴅᴇʀ(직접 태스크가 모두 완료 + 하위 폴더도 모두 끝남, ʜᴀʙɪᴛꜱ 제외)는 끝난 날 기준 **년·분기·달 회고** 모두의 ꜰᴏʟᴅᴇʀ 에 연결
- 필요한 회고 페이지(`2026`, `2026 Q4`, `2026-12`)가 없으면 만들고 ᴜᴘᴘᴇʀ ʀᴇᴠɪᴇᴡ 로 이어 줌 (달 페이지에는 KPT 틀)
- 기본은 **추가만** 해요(`SYNC_MODE=add`). 완료를 취소한 태스크까지 빼려면 `SYNC_MODE=exact`

분기·년 회고의 태스크 수는 ꜱᴜᴍᴍᴀʀʏ 수식이 하위 회고에서 더해서 보여 줘요 (노션 API가 관계를 한 번에 100개까지만 써서, 태스크는 달에만 붙여요).

## 세팅

1. https://www.notion.so/profile/integrations 에서 내부 통합 만들기 → 토큰 복사
2. 노션 ᴅᴀᴛᴀʙᴀꜱᴇ 페이지 → ··· → 연결 → 방금 만든 통합 추가
3. GitHub 레포 Settings → Secrets → Actions 에 `NOTION_TOKEN` 등록
4. Actions 탭 → review-sync → Run workflow (처음엔 dry_run 체크)

로컬 실행: `npm install && NOTION_TOKEN=... npm run review-sync:dry`

## books-sync + 책등 서재 위젯

매시간 돌아요.

1. ʙᴏᴏᴋꜱ DB에서 ꜰᴇᴛᴄʜᴇᴅ 가 꺼진 책을 알라딘에서 찾아(ISBN 우선, 없으면 제목) 저자·출판사·출간일·장르·쪽수·표지·링크를 채우고 ꜰᴇᴛᴄʜᴇᴅ 를 켜요. 다시 채우고 싶으면 체크를 끄면 돼요.
2. ꜱᴘɪɴᴇ 이 비어 있으면 제목에서 정해지는 차분한 색을 넣어요. `#3D405B` 처럼 직접 바꿔도 돼요.
3. DB 전체로 `dist/index.html` 책등 서재를 만들어 GitHub Pages에 올려요. 노션에서 `/embed` 로 그 주소를 붙이면 끝.
   책 두께는 쪽수, 읽는 중인 책에는 빨간 책갈피, 마우스를 올리면 표지가 보여요.

추가로 필요한 것: 알라딘 TTB 키(https://www.aladin.co.kr/ttb/wblog_manage.aspx) → Secrets `ALADIN_TTB_KEY`, 레포 Settings → Pages → Source 를 GitHub Actions 로.
GitHub Pages 주소는 누구나 열 수 있어서 서재에 있는 책 제목·저자·별점이 공개돼요.
