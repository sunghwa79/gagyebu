# 우리 가계부 (gagyebu)

부부 공용 가계부 — **마찰 없는 한 줄 입력**. "스벅 5000" 한 줄이면 금액·카테고리 자동.

설계 문서: `~/.gstack/projects/gagyebu/one-gagyebu-design-20260720-092916.md`
(office-hours → plan-eng-review 를 거친 승인 설계 + 리뷰 리포트)

## 이 샘플이 하는 것 (1단계, 크레덴셜 불필요)
- **한 줄 입력** → 파서가 금액 추출 + 규칙표로 카테고리 자동 추측 (`src/lib/parse.js`)
- **낙관적 저장** — 입력 즉시 화면 반영 (지금은 localStorage, Supabase 로 교체 예정)
- **미분류 보정 = 학습** — 미분류 건을 한 번 분류하면 규칙표에 저장, 다음부터 자동
- **이번 달 요약** — 카테고리별 합계 + 예산 대비 바, 미분류도 총액에 포함 + 넛지
- **예산** — 카테고리별 월 예산, 새 달엔 지난달 값 자동 이월
- **KST 월 경계** — 밤 지출이 옆 달로 새지 않음

## 실행
```bash
npm install
npm run dev      # 브라우저에서 http://localhost:5173
npm test         # 파서 유닛테스트 (Vitest)
```
지금은 데이터가 브라우저 localStorage 에만 저장됩니다 (기기 간 공유 X). 부부 공유는 아래 2단계.

## 2단계 — Supabase 로 부부 실시간 공유
`src/lib/store.js` 의 함수 시그니처를 유지한 채 localStorage → Supabase 로 교체하면 App.jsx 는 안 바뀝니다.

### 마이그레이션 SQL (3 테이블 + 2-UID allowlist RLS)
```sql
-- 두 사람의 auth UID (각자 매직링크 최초 로그인 후 auth.users 에서 확인해 치환)
-- 예: '11111111-...'(나), '22222222-...'(배우자)

create table expenses (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid(),
  amount integer not null check (amount > 0),
  category text not null,
  raw_text text not null,
  spent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create table category_rules (
  id bigint generated always as identity primary key,
  keyword text not null,
  category text not null,
  updated_at timestamptz not null default now()
);
create table budgets (
  id bigint generated always as identity primary key,
  category text not null,
  month text not null,           -- 'YYYY-MM'
  amount integer not null check (amount >= 0),
  unique (category, month)
);

-- RLS: 두 UID 만 접근 (email 매칭 금지 — 신원 혼동 버그 회피)
alter table expenses enable row level security;
alter table category_rules enable row level security;
alter table budgets enable row level security;

create policy household_only on expenses
  for all using (auth.uid() = any (array['<나-UID>','<배우자-UID>']::uuid[]))
  with check   (auth.uid() = any (array['<나-UID>','<배우자-UID>']::uuid[]));
-- category_rules, budgets 도 동일 정책 (using/with check) 추가.
```

### Supabase 클라이언트 (세션 지속 필수)
```js
createClient(url, anonKey, {
  auth: { persistSession: true, autoRefreshToken: true }, // 매 세션 재로그인 방지
});
```
Realtime: `expenses` 테이블 변경 구독 → 한 명이 입력하면 상대 화면 자동 갱신.

## 다음 단계 (NOT in scope 지금은)
카드 문자/영수증 OCR, LLM 파싱, 그래프, 다중 통화. 2주 실사용 후 "매일 켜지는가" 보고 결정.
