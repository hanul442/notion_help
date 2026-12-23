# 데이터베이스

Supabase 프로젝트 `life-planner` (서울, ap-northeast-2)에 이미 적용되어 있어요.

- 표: areas, folders, tasks, habits, habit_logs, memos, reviews
- 보기: folder_progress (폴더별 진행률과 지금쯤 계획)
- 모든 표는 로그인한 본인 행만 읽고 쓸 수 있어요 (owner = auth.uid()).
- 노션에서 옮긴 행은 owner가 비어 있다가, 주인 메일로 처음 로그인할 때 `claim_import()`가 가져가요.
- 가입은 private.app_config의 owner_email 한 주소만 돼요. 그 값은 레포에 두지 않아요.
