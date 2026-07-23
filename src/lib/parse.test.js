import { describe, it, expect } from "vitest";
import { parseAmount, matchCategory, extractMerchant, parseEntry } from "./parse.js";

describe("parseAmount", () => {
  it("일반 숫자", () => expect(parseAmount("스벅 5000")).toBe(5000));
  it("콤마", () => expect(parseAmount("5,000")).toBe(5000));
  it("천 단위", () => expect(parseAmount("김밥 5천")).toBe(5000));
  it("만 단위", () => expect(parseAmount("2만")).toBe(20000));
  it("소수 만 단위 (1.5만=15000)", () => expect(parseAmount("장보기 1.5만")).toBe(15000));
  it("k 단위", () => expect(parseAmount("5k")).toBe(5000));
  it("만+천 조합", () => expect(parseAmount("1만5천")).toBe(15000));
  it("금액 없으면 null", () => expect(parseAmount("스벅")).toBeNull());
  it("빈 문자열 null", () => expect(parseAmount("")).toBeNull());
  it("0 이하는 null", () => expect(parseAmount("0")).toBeNull());
});

describe("extractMerchant", () => {
  it("금액 토큰 제거", () => expect(extractMerchant("스벅 5000")).toBe("스벅"));
  it("만 단위 제거", () => expect(extractMerchant("장보기 1.5만")).toBe("장보기"));
  it("원 접미 제거", () => expect(extractMerchant("택시 12000원")).toBe("택시"));
});

describe("matchCategory", () => {
  const rules = [
    { keyword: "스벅", category: "카페·간식" },
    { keyword: "택시", category: "교통" },
    { keyword: "김밥", category: "식비" },
  ];
  it("부분일치", () => expect(matchCategory("스벅 5000", rules)).toBe("카페·간식"));
  it("다른 규칙", () => expect(matchCategory("택시 9000", rules)).toBe("교통"));
  it("매칭 실패 → 미분류", () => expect(matchCategory("병원 30000", rules)).toBe("미분류"));
  it("빈 규칙표 → 미분류", () => expect(matchCategory("스벅 5000", [])).toBe("미분류"));
  it("동률이면 최신(뒤) 규칙 우선", () => {
    const dup = [
      { keyword: "스벅", category: "식비" },
      { keyword: "스벅", category: "카페·간식" },
    ];
    expect(matchCategory("스벅", dup)).toBe("카페·간식");
  });
});

describe("parseEntry", () => {
  const rules = [{ keyword: "스벅", category: "카페·간식" }];
  it("정상 입력", () => {
    const e = parseEntry("스벅 5000", rules);
    expect(e).toMatchObject({ amount: 5000, category: "카페·간식", merchant: "스벅", ok: true });
  });
  it("금액 없으면 ok=false", () => {
    const e = parseEntry("스벅", rules);
    expect(e.ok).toBe(false);
    expect(e.amount).toBeNull();
  });
});
