// KST(UTC+9) 기준 날짜/월 계산.
// 이유: toISOString()은 UTC라 00~08시 KST 지출이 전날/옆 달로 새는 버그(team-portal에서 확인된 클래스).

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

// Date → KST 기준 Date 값(UTC 필드에 KST 벽시계가 들어간 형태)
function toKst(date) {
  return new Date(date.getTime() + KST_OFFSET_MS);
}

// "YYYY-MM" (KST 기준). 예산·요약의 월 키.
export function monthKey(date = new Date()) {
  const k = toKst(date);
  const y = k.getUTCFullYear();
  const m = String(k.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

// "YYYY-MM-DD" (KST 기준). 지출 표시용.
export function dayKey(date = new Date()) {
  const k = toKst(date);
  const y = k.getUTCFullYear();
  const m = String(k.getUTCMonth() + 1).padStart(2, "0");
  const d = String(k.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// 지난달 월 키 — 예산 자동 이월용.
export function prevMonthKey(mk) {
  const [y, m] = mk.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1)); // m-2: 0-index + 이전 달
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
