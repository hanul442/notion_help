# 한 걸음 플래너 (Cloudflare + 노션)

노션 라이프 OS를 그대로 데이터베이스로 쓰는 개인 대시보드예요. Vercel·Supabase 없이 Cloudflare 무료 요금제 안에서 돌아요.
지금은 **기술 뼈대만** 있어요. 진짜 화면과 DB 속성은 인터뷰를 마친 뒤 넣어요. 그 전까지 `public/index.html` 은 노션 연결이 잘 되는지 숫자로만 보여 줘요.

## 구조

```
브라우저 ──(Cloudflare Access: 내 메일 코드로만 통과)──▶ Worker 하나 (hangeoreum-planner)
                                                     ├─ /          화면 파일 (public/)
                                                     └─ /api/*     노션 중계 ──▶ 노션 API
                                                                     │
                                                                     └─ KV 캐시 (묶음 하나)
```

- **화면과 중계가 한 주소**예요. 잠금 하나로 둘 다 막혀요.
- **노션 토큰은 Worker 비밀값**에만 있어요. 브라우저에는 절대 안 내려가요.
- **속도**: 노션은 초당 3번까지만 받아요. 그래서 분야·폴더·할 일·오늘 회고를 한 번에 읽어 묶음 하나(snapshot)로 KV에 넣어 두고, 화면은 늘 그 묶음을 바로 받아요.
  - 5분마다 크론이 미리 새로 읽어요.
  - 묶음이 1분보다 오래됐으면 화면에는 있는 걸 주고 뒤에서 새로 읽어요.
  - 화면에서 고치면 노션에 쓴 다음 묶음도 바로 고쳐요. 그래서 고친 게 5분 기다리지 않고 보여요.
  - 노션 호출은 한 줄로 세워 350ms 간격으로 보내고, 그래도 429가 오면 노션이 알려 준 시간만큼 쉬고 다시 보내요.
- **진행률**은 노션 ᴘʀᴏɢʀᴇꜱꜱ 수식 대신 Worker가 직접 세요. 관계가 많으면 API가 주는 수식 값이 정확하지 않을 수 있어서요. 하위 폴더 할 일까지 합치고, 기간 대비 위치(behind), 마감 지난 일(late), 다음 할 일(nextUp)도 같이 계산해요.
- **이중 잠금**: Cloudflare Access가 앞에서 막고, Worker도 Access가 붙여 준 로그인 표(JWT)를 한 번 더 확인해요. 설정값이 비어 있으면 Worker는 모두 막아요.
- **쓰기 범위**: 묶음 안에 있는 할 일과 오늘 회고만 고칠 수 있어요. 다른 노션 페이지는 이 중계로 못 건드려요. 다른 사이트에서 몰래 보내는 쓰기 요청도 막아요.

## 폴더

```
planner/
  wrangler.jsonc     Worker 설정 (화면 폴더, KV, 5분 크론)
  public/            화면 (지금은 연결 확인 페이지)
  src/
    index.ts         입구: /api 는 중계로, 나머지는 화면으로. 크론 처리
    api.ts           API 주소들과 쓰기 → 캐시 바로 고치기
    access.ts        Access 로그인 표 확인
    notion.ts        노션 호출기 (줄 세우기, 429 재시도, 쪽 넘기기)
    snapshot.ts      노션 행 → 화면 데이터, 진행률 계산
    cache.ts         KV 캐시 규칙
    schema.ts        ★ 노션 DB id·속성 이름 지도. 인터뷰 뒤 DB가 바뀌면 여기만 고쳐요
    props.ts         노션 속성 읽기·쓰기 도우미
    dates.ts         서울 날짜
  test/              vitest (22개)
```

## API

| 주소 | 하는 일 |
| --- | --- |
| `GET /api/health` | 잠금 통과 확인 |
| `GET /api/snapshot` | 화면 데이터 묶음 (`X-Snapshot-Age`: 몇 초 전 것인지) |
| `POST /api/refresh` | 지금 바로 노션에서 다시 읽기 |
| `PATCH /api/tasks/:id` | `{ "done": true }` 끝내기(ᴄᴏᴍᴘʟᴇᴛᴇᴅ ᴀᴛ=오늘) · `{ "now": true }` · `{ "deadline": "2026-12-31" }` |
| `POST /api/tasks` | `{ "name", "folderId"?, "deadline"?, "now"?, "size"? }` 새 할 일 |
| `PATCH /api/review/today` | `{ "keep"?, "problem"?, "try"?, "habits"?: { "water": true } }` 오늘 매일 회고 |

오늘 매일 회고 페이지는 레포 루트의 review-sync 가 매일 자정에 만들어요. 아직 없으면 409를 돌려줘요.

## 한서님이 할 일 (처음 한 번)

준비물: 컴퓨터 터미널, Node 22.

1. **Cloudflare 가입**: https://dash.cloudflare.com/sign-up (무료 요금제면 충분해요).
2. **노션 토큰**: review-sync 에 쓰는 통합 토큰을 그대로 써도 돼요. 새로 만들려면 https://www.notion.so/profile/integrations 에서 내부 통합을 만들고, 노션 ᴅᴀᴛᴀʙᴀꜱᴇ 페이지 → ··· → 연결에 추가해요.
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
7. **확인**: 주소를 열면 메일 코드 화면이 나오고, 통과하면 분야·폴더·할 일 숫자가 보여요.

## 로컬에서 돌려 보기

```bash
cp .dev.vars.example .dev.vars   # NOTION_TOKEN 채우기
npm run dev                      # http://localhost:8787
npm test
npm run typecheck
```

`.dev.vars` 의 `DEV_SKIP_ACCESS=1` 은 로컬에서만 잠금을 건너뛰어요. 배포된 Worker에는 넣지 마세요.

## 무료 한도

- Workers 요청 하루 10만 번, KV 읽기 하루 10만 번, KV 쓰기 하루 1,000번.
- 5분 크론이 하루 288번 써요. 화면에서 고칠 때마다 1번씩 더 써요. 하루 수백 번 고쳐도 넉넉해요.
- 노션 데이터는 Cloudflare 계정의 KV 안에만 있어요. 레포에는 아무 데이터도 들어가지 않아요.

## 아직 안 한 것

- 진짜 화면 (인터뷰 뒤)
- DB 속성 확정 (인터뷰 뒤, `src/schema.ts`)
- 메모·책 등 다른 DB, 새 매일 회고 만들기
