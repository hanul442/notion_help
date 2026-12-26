# 한 걸음 플래너 (Cloudflare + 노션)

노션 라이프 OS를 그대로 데이터베이스로 쓰는 개인 대시보드예요. Vercel·Supabase 없이 Cloudflare 무료 요금제 안에서 돌아요.

## 화면 여섯 개

폰에서는 아래 탭 다섯 개(홈·프로젝트·습관·관리·더보기), 컴퓨터에서는 왼쪽 메뉴로 다녀요. 그래프는 모두 노션 수식이 아니라 Worker와 화면이 직접 세요.

| 화면 | 들어 있는 것 |
| --- | --- |
| 홈·오늘 | 큰 숫자 셋(오늘 끝낸 수·연속 기록·진행률 오른 폭), 지금 할 것 3개(끝내면 붙는 점수), 수집 버튼, 오늘 습관, 이번 주 막대, 이번 달 배정·완료·연기, 시즌 티어 상위 5개 |
| 프로젝트 | 폴더 카드 격자(진행률·늦음 표시). 누르면 번업 그래프, 마감 일정표, 할 일, 메모 |
| 습관 | 오늘 체크, 습관별 7일 칸과 연속 기록, 주간 달성률 선, 1년 달력, 요일별 막대 |
| 관리 | 보관함 정리, 상태 보드(에너지 거르기, 다음 상태로 옮기기), 기한 초과·연기, 분야·폴더 |
| 성과 | 시즌 티어(분야별 카드·다음 티어까지·이번 주 오른 점수·지난 시즌·시즌 합계 선), 달 고르기 + 배정·완료·연기 도넛, 상태 추이, S1~S8 크기 추이, 습관 달성률, 마감 지킨 비율, 분야별 막대, 1년 잔디 |
| 회고·메모 | 오늘 회고 세 줄, 지난 7일, 정리 안 된 메모 |

## 시즌 티어

노션 ᴀʀᴇᴀ 의 ꜱᴄᴏʀᴇ·ᴛɪᴇʀ 수식과 같은 규칙을 `shared/tier.ts` 가 직접 계산해요(수식 값은 관계가 많으면 API에서 부정확할 수 있어서요). 분기가 한 시즌이고, 분야마다 따로 0점부터 쌓여요.

- 이번 시즌에 끝낸 할 일: S1(xꜱ) 5 · S2(ꜱ) 10 · S3(ᴍ) 20 · S5(ʟ) 40 · S8(xʟ) 80 · 크기 없음 10. 분야에 바로 붙은 할 일과 3단계 아래 폴더까지의 할 일을 세요. 습관 폴더 할 일은 빼요.
- 폴더와 바로 아래 폴더의 할 일이 모두 끝났고 마지막으로 끝낸 날이 이번 시즌이면 폴더마다 100
- 습관 폴더: 이번 시즌에 끝낸 할 일 7개마다 30
- ᴄᴏɴᴛᴇɴᴛ DB에서 ꜱᴛᴀɢᴇ=업로드 완료, ᴜᴘʟᴏᴀᴅ 가 이번 시즌인 것마다 40
- 구간: ɪʀᴏɴ 0 · ʙʀᴏɴᴢᴇ 100 · ꜱɪʟᴠᴇʀ 250 · ɢᴏʟᴅ 450 · ᴘʟᴀᴛɪɴᴜᴍ 700 · ᴅɪᴀᴍᴏɴᴅ 1000 · ᴍᴀꜱᴛᴇʀ 1400

하루 한 번 분야별 점수를 기록(history)에 남겨서 시즌 합계 선과 "이번 주 +점수"를 그려요. 지난 시즌 점수는 지금 노션 데이터로 다시 센 값이라, 그때 노션에 보이던 값과 조금 다를 수 있어요.

## 수집 (붙여넣기 → 나누기 → 확인)

종이에 적은 섞인 메모를 통째로 붙여넣으면 줄마다 할 일/메모와 폴더를 추정해 확인 화면에 보여 줘요. 확인을 누른 것만 노션에 들어가요.

1. **규칙 먼저**: `- `, `[]`, `□` 로 시작하거나 `하기`·`까지` 로 끝나면 할 일, `*`, `>`, `생각:` 이나 `?` 는 메모, `#폴더이름` 은 그 폴더로.
2. **남은 줄만 AI로**: Cloudflare Workers AI 무료 모델(`@cf/google/gemma-3-12b-it`, `AI_MODEL` 변수로 바꿀 수 있음)에 보내요. 10초 안에 답이 없거나 무료 한도를 넘기면 AI 없이 진행해요.
3. **저장**: 할 일은 ꜱᴛᴀᴛᴇ=보관함으로, 메모는 ᴍᴇᴍᴏ DB에 ᴛʏᴘᴇ=아이디어로 들어가요.

## 노션 DB에 더한 칸

TASKS DB에 두 칸을 더했어요(2026-12-25). 기존 칸은 그대로예요.

- **ꜱᴛᴀᴛᴇ** (선택): 보관함·할 일·진행 중·막힘·완료·취소. 비어 있으면 할 일, ᴄᴏᴍᴘʟᴇᴛᴇᴅ ᴀᴛ 이 있으면 완료로 봐요. 상태 보드와 상태 추이 그래프가 이 칸을 써요.
- **ꜰɪʀꜱᴛ ᴅᴇᴀᴅʟɪɴᴇ** (날짜): 처음 잡은 마감. 화면에서 마감을 바꾸면 자동으로 채워요. 마감이 이보다 늦으면 연기로 세요.

## 구조

```
브라우저 ──(Cloudflare Access: 내 메일 코드로만 통과)──▶ Worker 하나 (hangeoreum-planner)
                                                     ├─ /          화면 파일 (web/ → dist/)
                                                     └─ /api/*     노션 중계 ──▶ 노션 API
                                                                     ├─ KV 캐시 (묶음 하나 + 날짜별 기록)
                                                                     └─ Workers AI (수집 분류)
```

- **화면과 중계가 한 주소**예요. 잠금 하나로 둘 다 막혀요.
- **노션 토큰은 Worker 비밀값**에만 있어요. 브라우저에는 절대 안 내려가요.
- **속도**: 노션은 초당 3번까지만 받아요. 그래서 분야·폴더·할 일·1년치 매일 회고·메모·업로드 끝낸 콘텐츠를 한 번에 읽어 묶음 하나(snapshot)로 KV에 넣어 두고, 화면은 늘 그 묶음을 바로 받아요.
  - 5분마다 크론이 미리 새로 읽어요. 하루 한 번은 그날 숫자를 기록(history)에 더해서 상태 추이 그래프를 그려요.
  - 묶음이 1분보다 오래됐으면 화면에는 있는 걸 주고 뒤에서 새로 읽어요.
  - 화면에서 고치면 노션에 쓴 다음 묶음도 바로 고쳐요. 화면도 먼저 바꿔 보여 주고, 실패하면 되돌려요.
  - 폰에서 열면 지난번 묶음을 기기에 저장해 둔 걸 먼저 보여 주고 새 묶음으로 바꿔요.
  - 노션 호출은 한 줄로 세워 350ms 간격으로 보내고, 그래도 429가 오면 노션이 알려 준 시간만큼 쉬고 다시 보내요.
- **이중 잠금**: Cloudflare Access가 앞에서 막고, Worker도 Access가 붙여 준 로그인 표(JWT)를 한 번 더 확인해요. 설정값이 비어 있으면 Worker는 모두 막아요.
- **쓰기 범위**: 묶음 안에 있는 할 일·메모와 오늘 회고만 고칠 수 있어요. 다른 노션 페이지는 이 중계로 못 건드려요. 다른 사이트에서 몰래 보내는 쓰기 요청도 막아요.

## 폴더

```
planner/
  wrangler.jsonc     Worker 설정 (화면 폴더 dist, KV, AI, 5분 크론)
  web/               화면 (React + Vite). screens/ 에 화면 여섯 개, charts.tsx 에 그래프
  shared/            화면과 Worker가 같이 쓰는 계산 (진행률, 그래프 숫자, 티어, 수집 규칙, 날짜)
  src/
    index.ts         입구: /api 는 중계로, 나머지는 화면으로. 크론 처리
    api.ts           API 주소들과 쓰기 → 캐시 바로 고치기
    ai.ts            수집 분류 (규칙 → Workers AI)
    access.ts        Access 로그인 표 확인
    notion.ts        노션 호출기 (줄 세우기, 429 재시도, 쪽 넘기기)
    snapshot.ts      노션 행 → 화면 데이터
    cache.ts         KV 캐시 규칙
    schema.ts        ★ 노션 DB id·속성 이름 지도. DB가 바뀌면 여기만 고쳐요
    props.ts         노션 속성 읽기·쓰기 도우미
  test/              vitest (61개, 화면 여섯 개 그리기 포함)
```

## API

| 주소 | 하는 일 |
| --- | --- |
| `GET /api/health` | 잠금 통과 확인 |
| `GET /api/snapshot` | 화면 데이터 묶음 (`X-Snapshot-Age`: 몇 초 전 것인지) |
| `POST /api/refresh` | 지금 바로 노션에서 다시 읽기 |
| `PATCH /api/tasks/:id` | `state`, `done`, `now`, `deadline`, `size`, `folderId` 중 바꿀 것만 |
| `POST /api/tasks` | `{ "name", "folderId"?, "deadline"?, "now"?, "size"? }` 새 할 일 |
| `POST /api/capture/classify` | `{ "text" }` 붙여넣은 글을 줄마다 나누기 (저장 안 함) |
| `POST /api/capture/commit` | `{ "items": [...] }` 확인한 줄만 노션에 넣기 (한 번에 50줄까지). 못 넣은 줄은 `failedIdx` 로 알려 줘요 |
| `PATCH /api/memos/:id` | `{ "done": true }` 메모 정리 끝 |
| `PATCH /api/review/today` | `{ "keep"?, "problem"?, "try"?, "habits"?: { "water": true } }` 오늘 매일 회고 |

오늘 매일 회고 페이지는 레포 루트의 review-sync 가 매일 자정에 만들어요. 아직 없으면 409를 돌려줘요.

## 한서님이 할 일 (처음 한 번)

준비물: 컴퓨터 터미널, Node 22.

1. **Cloudflare 가입**: https://dash.cloudflare.com/sign-up (무료 요금제면 충분해요).
2. **노션 토큰**: review-sync 에 쓰는 통합 토큰을 그대로 써도 돼요. 새로 만들려면 https://www.notion.so/profile/integrations 에서 내부 통합을 만들고, 노션 ᴅᴀᴛᴀʙᴀꜱᴇ 페이지 → ··· → 연결에 추가해요. ᴄᴏɴᴛᴇɴᴛ DB도 같은 통합에 연결돼 있어야 업로드 점수가 티어에 들어가요(안 돼 있으면 업로드 점수만 0으로 보여요).
3. **설치와 로그인**
   ```bash
   cd planner
   npm install
   npx wrangler login
   ```
4. **캐시(KV) 만들기**: 아래 명령이 보여 주는 `id` 를 `wrangler.jsonc` 의 `REPLACE_WITH_KV_ID` 자리에 넣어요.
   ```bash
   npx wrangler kv namespace create CACHE
   ```
5. **첫 배포**
   ```bash
   npx wrangler secret put NOTION_TOKEN
   npm run deploy
   ```
   `https://hangeoreum-planner.<계정이름>.workers.dev` 주소가 나와요. 이때는 아직 잠금 설정 전이라 Worker가 모든 API를 막아요(정상).
6. **잠금 켜기 (Cloudflare Access)**
   1. 대시보드 → Workers & Pages → hangeoreum-planner → 설정 → 도메인 및 경로 → workers.dev 줄의 **Cloudflare Access 사용**을 켜요. 처음이면 Zero Trust 팀 이름을 정하라고 해요(무료, 50명까지).
   2. 만들어진 Access 애플리케이션의 정책을 열어 **포함 → 이메일 → 한서님 메일 하나**만 남겨요. 로그인 방법은 **One-time PIN**(메일로 코드 받기)이면 돼요.
   3. 그 애플리케이션 화면에서 **Application Audience (AUD) 태그**를 복사해요. 팀 주소는 `팀이름.cloudflareaccess.com` 이에요.
   4. 세 값을 Worker 비밀값으로 넣어요.
      ```bash
      npx wrangler secret put ACCESS_TEAM_DOMAIN
      npx wrangler secret put ACCESS_AUD
      npx wrangler secret put ALLOWED_EMAILS
      ```
7. **확인**: 주소를 열면 메일 코드 화면이 나오고, 통과하면 홈 화면이 떠요. 폰에서는 브라우저 메뉴의 **홈 화면에 추가**로 앱처럼 쓸 수 있어요.
8. **분류 AI**: 따로 할 일은 없어요. `wrangler.jsonc` 의 `ai` 묶음만으로 Workers AI 무료 한도(하루 1만 뉴런)를 써요. 한도를 넘기거나 AI가 답을 못 하면 규칙으로 나눈 결과만 보여 주고, 못 나눈 줄은 보관함에 할 일로 들어가요.

## 로컬에서 돌려 보기

```bash
cp .dev.vars.example .dev.vars   # NOTION_TOKEN 채우기
npm run build                    # wrangler 가 dist/ 를 찾아서 먼저 한 번 빌드해요
npm run dev:worker               # http://localhost:8787 (Worker + 노션)
npm run dev                      # 화면만 고칠 때. /api 는 8787로 넘겨요
npm test
npm run typecheck
npm run build:demo               # 노션 없이 예시 데이터로 도는 미리보기 (dist-demo/)
```

`.dev.vars` 의 `DEV_SKIP_ACCESS=1` 은 로컬에서만 잠금을 건너뛰어요. 배포된 Worker에는 넣지 마세요.

## 무료 한도

- Workers 요청 하루 10만 번, KV 읽기 하루 10만 번, KV 쓰기 하루 1,000번.
- 5분 크론이 하루 288번 써요. 화면에서 고칠 때마다 1번씩 더 써요. 하루 수백 번 고쳐도 넉넉해요.
- Workers AI 하루 1만 뉴런. 수집 한 번에 남은 줄만 보내서 하루 수십 번은 넉넉해요.
- 노션 데이터는 Cloudflare 계정의 KV 안에만 있어요. 레포에는 아무 데이터도 들어가지 않아요.

## 아직 확인 못 한 것

- 진짜 노션·Cloudflare·Workers AI 에 붙여서는 아직 안 돌려 봤어요. 테스트는 노션 응답을 흉내 내서 돌렸어요.
- AI 분류가 한국어 메모를 얼마나 잘 나누는지는 실제로 써 보며 맞춰야 해요.
