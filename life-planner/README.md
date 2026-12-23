# 한 걸음

하루하루 한 걸음씩 나아가는 걸 한눈에 보는 개인 라이프 대시보드예요.
폴더(프로젝트)별 진행률과 계획 대비 위치, 다음 할 일, 할 일 보드, 습관, 세 줄 회고를 한 화면에 모았어요.

- 화면: 차분한 회색/검정 바탕, 유리 카드, 포인트 색 그린. 밝게·어둡게 둘 다.
- 기기: 폰(아래 메뉴), 폴드·태블릿(한 줄), 노트북·큰 모니터(두 줄).
- 데이터: Supabase (서울). 로그인한 본인만 읽고 써요.

## 실행

```bash
npm install
npm run dev
```

`.env.example`의 값이 기본으로 들어 있어서 따로 설정하지 않아도 돼요.

## 배포 (Vercel)

1. vercel.com/new 에서 notion_help 레포를 고르고, Root Directory를 `life-planner`로 바꾼 뒤 Deploy를 눌러요. 나머지는 기본값(Vite) 그대로면 돼요.
2. Supabase 대시보드 > Authentication > URL Configuration의 Site URL을 배포된 주소로 바꿔요. 확인 메일 링크가 앱으로 돌아오게 하려는 거예요.

## 테스트

```bash
npm test
```
