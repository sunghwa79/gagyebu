// 한 줄 입력 파서 — 이 앱의 심장. 순수 함수라 100% 유닛테스트 대상.
// "스벅 5000" → { amount: 5000, category: "카페·간식", merchant: "스벅" }

import { UNCATEGORIZED } from "./categories.js";

// 금액 추출. 지원 포맷: 5000 / 5,000 / 5천 / 1.5만 / 2만 / 5k
// 못 읽으면 null (호출부가 저장 거부). 0 이하도 null.
export function parseAmount(text) {
  if (!text) return null;
  const t = String(text).replace(/,/g, "").toLowerCase();

  let total = 0;
  let matched = false;

  const man = t.match(/(\d+\.?\d*)\s*만/); // 1.5만 = 15000
  if (man) {
    total += parseFloat(man[1]) * 10000;
    matched = true;
  }
  const cheon = t.match(/(\d+\.?\d*)\s*천/); // 5천 = 5000
  if (cheon) {
    total += parseFloat(cheon[1]) * 1000;
    matched = true;
  }

  if (!matched) {
    const k = t.match(/(\d+\.?\d*)\s*k/); // 5k = 5000
    if (k) {
      total = parseFloat(k[1]) * 1000;
      matched = true;
    }
  }

  if (!matched) {
    const plain = t.match(/\d+\.?\d*/); // 5000
    if (plain) {
      total = parseFloat(plain[0]);
      matched = true;
    }
  }

  if (!matched) return null;
  const rounded = Math.round(total);
  return rounded > 0 ? rounded : null;
}

// 금액 토큰을 뺀 가맹점 문자열(정규화).
export function extractMerchant(text) {
  return String(text || "")
    .replace(/[\d.,]+\s*(만|천|k|원)?/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// 카테고리 자동 추측. 규칙표 부분일치, 완전일치 > 부분일치, 동률이면 최신 규칙(배열 뒤)이 우선.
// 못 맞추면 '미분류' — 미분류도 예산 총액에 잡히므로(요약 화면) 남은예산이 새지 않음.
export function matchCategory(text, rules) {
  if (!text || !rules || rules.length === 0) return UNCATEGORIZED;
  const merchant = extractMerchant(text).toLowerCase();
  const hay = String(text).toLowerCase();

  let exact = null;
  let partial = null;
  for (const r of rules) {
    const kw = r.keyword.toLowerCase();
    if (merchant && merchant === kw) exact = r; // 동률 시 뒤(최신)가 덮어씀
    else if (hay.includes(kw)) partial = r;
  }
  const hit = exact || partial;
  return hit ? hit.category : UNCATEGORIZED;
}

// 입력 텍스트 한 줄 → 파싱 결과. amount 가 null 이면 저장 거부.
export function parseEntry(text, rules) {
  const amount = parseAmount(text);
  return {
    amount,
    merchant: extractMerchant(text),
    category: matchCategory(text, rules),
    raw_text: String(text || "").trim(),
    ok: amount !== null,
  };
}
