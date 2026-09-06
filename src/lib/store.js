// 로컬 우선(optimistic) 저장소. 지금은 localStorage, 나중에 Supabase 로 교체.
// 이 파일의 함수 시그니처만 유지하면 App.jsx 는 안 바뀐다 (스토리지 추상화).
// Supabase 판에서는 각 write 를 낙관적으로: 로컬 state 먼저 갱신 → 백그라운드 upsert → 실패 시 재시도 큐.

import { SEED_RULES } from "./categories.js";
import { monthKey, dayKey, prevMonthKey } from "./kst.js";

const K = {
  expenses: "gagyebu.expenses",
  rules: "gagyebu.rules",
  budgets: "gagyebu.budgets",
  limits: "gagyebu.limits", // 월 가용 금액(항목 무관 총액) { "2026-07": 2000000 }
  backup: "gagyebu.backupMeta", // 마지막 백업 { at: ISO시각, n: 백업 당시 지출 건수 }
};

function read(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}
function write(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    /* 저장 실패 무시 (private mode 등) */
  }
}

let _id = Date.now();
function nextId() {
  _id += 1;
  return String(_id);
}

// 백업 메타 — 마지막으로 내보내기(백업)한 시각과 그때의 지출 건수.
// 백업 알림 배너가 "새 입력이 있고 하루 지났는지"를 판단하는 근거.
export function getBackupMeta() {
  return read(K.backup, null);
}
export function markBackup(n) {
  const meta = { at: new Date().toISOString(), n };
  write(K.backup, meta);
  return meta;
}

export function loadExpenses() {
  return read(K.expenses, []);
}

// 규칙 = 시드 + 사용자 학습분. 사용자 학습분이 뒤에 오므로 '최신 우선'과 일치.
export function loadRules() {
  return [...SEED_RULES, ...read(K.rules, [])];
}

export function loadBudgets() {
  return read(K.budgets, {}); // { "2026-07": { "식비": 300000, ... } }
}

// 낙관적 추가: 즉시 엔트리 반환(호출부가 바로 화면에 그림), 저장은 동기(localStorage).
// date: "YYYY-MM-DD"(KST 기준) 선택값. 없으면 오늘.
export function addExpense({ amount, category, raw_text, date }) {
  // 선택한 날짜가 있으면 그 날의 정오(KST)로 저장 → UTC 변환 시 날짜가 새지 않음.
  const base = date ? new Date(`${date}T12:00:00+09:00`) : new Date();
  const entry = {
    id: nextId(),
    amount,
    category,
    raw_text,
    spent_at: base.toISOString(),
    month: monthKey(base),
    day: dayKey(base),
  };
  const all = [entry, ...loadExpenses()];
  write(K.expenses, all);
  return entry;
}

export function updateExpense(id, patch) {
  const all = loadExpenses().map((e) => (e.id === id ? { ...e, ...patch } : e));
  write(K.expenses, all);
  return all;
}

export function deleteExpense(id) {
  const all = loadExpenses().filter((e) => e.id !== id);
  write(K.expenses, all);
  return all;
}

// 미분류 건 보정 = 규칙 학습. 가맹점 키워드 → 카테고리 매핑을 저장(가구 공유).
export function learnRule(keyword, category) {
  const kw = String(keyword || "").trim().toLowerCase();
  if (!kw) return;
  const userRules = read(K.rules, []).filter((r) => r.keyword.toLowerCase() !== kw);
  userRules.push({ keyword: kw, category });
  write(K.rules, userRules);
}

export function setBudget(month, category, amount) {
  const b = loadBudgets();
  b[month] = { ...(b[month] || {}), [category]: amount };
  write(K.budgets, b);
  return b;
}

// 해당 월 예산 — 없으면 지난달 예산 자동 이월(매달 1일 대비 바 소멸 방지).
export function budgetForMonth(month) {
  const b = loadBudgets();
  if (b[month]) return b[month];
  const prev = b[prevMonthKey(month)];
  return prev ? { ...prev } : {};
}

// ── 월 가용 금액(항목 구분 없는 총 예산) ────────────────
export function loadLimits() {
  return read(K.limits, {}); // { "2026-07": 2000000 }
}

export function setMonthlyLimit(month, amount) {
  const l = loadLimits();
  l[month] = Math.max(0, Math.round(Number(amount) || 0));
  write(K.limits, l);
  return l;
}

// 해당 월 가용 금액 — 없으면 지난달 값 자동 이월(매달 재입력 불필요). 없으면 0.
export function limitForMonth(month) {
  const l = loadLimits();
  if (l[month] != null) return l[month];
  const prev = l[prevMonthKey(month)];
  return prev != null ? prev : 0;
}

// ── 백업 / 복원 (origin 이동·기기 이전용) ────────────────
// localStorage 는 주소(origin)별로 분리되므로, localhost ↔ 127.0.0.1 처럼
// 접속 주소가 바뀌면 데이터가 안 보인다. 아래로 내보내고 다시 가져온다.

const BACKUP_VERSION = 1;

export function exportAll() {
  return JSON.stringify(
    {
      _app: "gagyebu",
      _version: BACKUP_VERSION,
      exported_at: new Date().toISOString(),
      expenses: read(K.expenses, []),
      rules: read(K.rules, []), // 사용자 학습분만(시드 제외)
      budgets: read(K.budgets, {}),
      limits: read(K.limits, {}),
    },
    null,
    2
  );
}

// mode: "merge"(기본, 지출 id 기준 병합) | "replace"(전량 교체)
export function importAll(json, mode = "merge") {
  let data;
  try {
    data = typeof json === "string" ? JSON.parse(json) : json;
  } catch {
    return { ok: false, error: "JSON 형식이 아니에요." };
  }
  if (!data || data._app !== "gagyebu" || !Array.isArray(data.expenses)) {
    return { ok: false, error: "가계부 백업 파일이 아니에요." };
  }

  if (mode === "replace") {
    write(K.expenses, data.expenses);
    write(K.rules, Array.isArray(data.rules) ? data.rules : []);
    write(K.budgets, data.budgets && typeof data.budgets === "object" ? data.budgets : {});
    write(K.limits, data.limits && typeof data.limits === "object" ? data.limits : {});
    return { ok: true, expenses: data.expenses.length, mode };
  }

  // merge: 지출은 id 기준 합집합(기존 우선 X → 들어온 것으로 덮되 중복 id 무시)
  const cur = read(K.expenses, []);
  const seen = new Set(cur.map((e) => e.id));
  let added = 0;
  for (const e of data.expenses) {
    if (e && e.id != null && !seen.has(e.id)) {
      cur.push(e);
      seen.add(e.id);
      added += 1;
    }
  }
  write(K.expenses, cur);

  // 규칙 병합(keyword 기준, 들어온 값 우선)
  const curRules = read(K.rules, []);
  const map = new Map(curRules.map((r) => [String(r.keyword).toLowerCase(), r]));
  for (const r of Array.isArray(data.rules) ? data.rules : []) {
    if (r && r.keyword) map.set(String(r.keyword).toLowerCase(), r);
  }
  write(K.rules, [...map.values()]);

  // 예산 병합(월 키 기준, 들어온 값 우선)
  const curBudgets = read(K.budgets, {});
  write(K.budgets, { ...curBudgets, ...(data.budgets || {}) });

  // 월 가용 금액 병합(월 키 기준, 들어온 값 우선)
  const curLimits = read(K.limits, {});
  write(K.limits, { ...curLimits, ...(data.limits || {}) });

  return { ok: true, expenses: added, mode };
}
