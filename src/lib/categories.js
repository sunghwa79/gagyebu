// 고정 6개 카테고리 (확장은 다음 단계).
export const CATEGORIES = ["식비", "카페·간식", "교통", "생활", "여가", "기타"];

export const UNCATEGORIZED = "미분류";

// 착수 시드 규칙표 — 빈 규칙표로 시작하면 첫 주 미분류 폭주 → 재포기(outside voice #5).
// 두 분 단골 가맹점을 여기에 추가하면 첫날부터 자동분류가 체감된다.
// keyword 는 raw_text 에 대한 부분일치(소문자 비교). 나중엔 DB category_rules 로 이동.
export const SEED_RULES = [
  { keyword: "스타벅스", category: "카페·간식" },
  { keyword: "스벅", category: "카페·간식" },
  { keyword: "투썸", category: "카페·간식" },
  { keyword: "커피", category: "카페·간식" },
  { keyword: "베이커리", category: "카페·간식" },
  { keyword: "파리바게", category: "카페·간식" },
  { keyword: "이마트", category: "생활" },
  { keyword: "마트", category: "생활" },
  { keyword: "편의점", category: "생활" },
  { keyword: "cu", category: "생활" },
  { keyword: "gs25", category: "생활" },
  { keyword: "다이소", category: "생활" },
  { keyword: "쿠팡", category: "생활" },
  { keyword: "김밥", category: "식비" },
  { keyword: "식당", category: "식비" },
  { keyword: "백반", category: "식비" },
  { keyword: "국밥", category: "식비" },
  { keyword: "치킨", category: "식비" },
  { keyword: "배달", category: "식비" },
  { keyword: "택시", category: "교통" },
  { keyword: "버스", category: "교통" },
  { keyword: "지하철", category: "교통" },
  { keyword: "주유", category: "교통" },
  { keyword: "기름", category: "교통" },
  { keyword: "주차", category: "교통" },
  { keyword: "영화", category: "여가" },
  { keyword: "노래방", category: "여가" },
  { keyword: "여행", category: "여가" },
  { keyword: "넷플릭스", category: "여가" },
];
