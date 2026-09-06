import { useState, useMemo, useCallback, useEffect } from "react";
import { CATEGORIES, UNCATEGORIZED } from "./lib/categories.js";
import { parseEntry } from "./lib/parse.js";
import { monthKey, dayKey, prevMonthKey } from "./lib/kst.js";
import * as store from "./lib/store.js";

const won = (n) => n.toLocaleString("ko-KR") + "원";

// 하루 총 지출 → 금액 구간 (점 색상 + 범례 공용).
// 0: 1만 미만 / 1: 5만 미만 / 2: 10만 미만 / 3: 10만 이상
const SPEND_TIERS = [
  { key: "t0", label: "1만원 미만", max: 10000 },
  { key: "t1", label: "5만원 미만", max: 50000 },
  { key: "t2", label: "10만원 미만", max: 100000 },
  { key: "t3", label: "10만원 이상", max: Infinity },
];
function tierOf(total) {
  return SPEND_TIERS.findIndex((t) => total < t.max);
}

// 백업 파일을 공유 시트(카톡/드라이브)로 보내거나, 미지원 시 파일 다운로드.
// 성공 시 true 반환(백업 시각 기록용). 사용자가 공유를 취소하면 false.
async function shareBackup() {
  const json = store.exportAll();
  const fname = `가계부백업_${dayKey()}.json`;
  const file = new File([json], fname, { type: "application/json" });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: "가계부 백업" });
      return true;
    }
  } catch {
    return false; // 공유 시트에서 취소 → 백업 안 된 것으로 처리
  }
  // 공유 미지원 → 파일 다운로드로 대체
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fname;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}

export default function App() {
  const [tab, setTab] = useState("input");
  const [expenses, setExpenses] = useState(() => store.loadExpenses());
  const [backupMeta, setBackupMeta] = useState(() => store.getBackupMeta());
  const [dismissed, setDismissed] = useState(false);
  const rules = store.loadRules(); // 시드 + 학습분 (매 렌더 재계산해도 가벼움)
  const month = monthKey();

  const refresh = useCallback(() => setExpenses(store.loadExpenses()), []);

  // 백업 알림 판단: 데이터가 있고, 마지막 백업 이후 '건수가 달라졌고' 하루 이상 지났을 때.
  const lastAt = backupMeta?.at || null;
  const daysSince = lastAt ? Math.floor((Date.now() - new Date(lastAt).getTime()) / 86400000) : Infinity;
  const changed = !backupMeta || expenses.length !== backupMeta.n;
  const needBackup = expenses.length > 0 && !dismissed && changed && daysSince >= 1;

  // 백업 실행(배너·백업탭 공용). 성공 시 백업 시각 기록.
  const doBackup = useCallback(async () => {
    const ok = await shareBackup();
    if (ok) {
      setBackupMeta(store.markBackup(store.loadExpenses().length));
      setDismissed(true);
    }
    return ok;
  }, []);

  return (
    <div className="app">
      <header>
        <h1>우리 가계부</h1>
        <div className="month">{month}</div>
      </header>

      <nav className="tabs">
        <button className={tab === "input" ? "on" : ""} onClick={() => setTab("input")}>입력</button>
        <button className={tab === "calendar" ? "on" : ""} onClick={() => setTab("calendar")}>달력</button>
        <button className={tab === "summary" ? "on" : ""} onClick={() => setTab("summary")}>이번 달</button>
        <button className={tab === "data" ? "on" : ""} onClick={() => setTab("data")}>백업</button>
      </nav>

      {needBackup && (
        <div className="backup-banner">
          <span className="bb-msg">
            💾 {lastAt ? `마지막 백업 후 ${daysSince}일 · 새로 입력한 내역이 있어요.` : "아직 백업한 적이 없어요."}
            {" "}데이터가 사라지지 않게 지금 백업하세요.
          </span>
          <div className="bb-actions">
            <button className="bb-primary" onClick={doBackup}>지금 백업</button>
            <button className="bb-dismiss" onClick={() => setDismissed(true)}>나중에</button>
          </div>
        </div>
      )}

      {tab === "input" && <InputTab rules={rules} expenses={expenses} refresh={refresh} month={month} />}
      {tab === "calendar" && <CalendarTab expenses={expenses} refresh={refresh} />}
      {tab === "summary" && <SummaryTab expenses={expenses} month={month} />}
      {tab === "data" && <DataTab expenses={expenses} refresh={refresh} onBackup={doBackup} />}
    </div>
  );
}

function InputTab({ rules, expenses, refresh, month }) {
  const [text, setText] = useState("");
  const [date, setDate] = useState(() => dayKey()); // 기본값: 오늘(KST)
  const [err, setErr] = useState("");

  function submit(e) {
    e.preventDefault();
    const parsed = parseEntry(text, rules);
    if (!parsed.ok) {
      setErr("금액을 못 읽었어요. 예: 스벅 5000, 장보기 1.5만");
      return;
    }
    // 낙관적: 즉시 저장 + 화면 갱신 (localStorage 는 동기, Supabase 판에선 백그라운드 upsert)
    store.addExpense({ amount: parsed.amount, category: parsed.category, raw_text: parsed.raw_text, date });
    setText("");
    setErr("");
    refresh();
  }

  // 선택 날짜(day) 최신순 → 같은 날은 입력 역순(기존 배열이 이미 최신 입력 먼저).
  const thisMonth = expenses
    .filter((x) => x.month === month)
    .slice()
    .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));

  return (
    <section>
      <form className="entry" onSubmit={submit}>
        <input
          className="date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <input
          autoFocus
          placeholder="스벅 5000"
          value={text}
          onChange={(e) => setText(e.target.value)}
          inputMode="text"
        />
        <button type="submit">추가</button>
      </form>
      {err && <div className="err">{err}</div>}
      <p className="hint">날짜 선택 후 가맹점 + 금액을 한 줄로. 카테고리는 자동으로 붙어요.</p>

      <ul className="list">
        {thisMonth.length === 0 && <li className="empty">아직 이번 달 입력이 없어요.</li>}
        {thisMonth.map((x) => (
          <ExpenseRow key={x.id} x={x} refresh={refresh} />
        ))}
      </ul>
    </section>
  );
}

function ExpenseRow({ x, refresh }) {
  const [editing, setEditing] = useState(false);
  const isUncat = x.category === UNCATEGORIZED;

  function fix(cat) {
    // 미분류 보정 = 규칙 학습 (가맹점 → 카테고리). 다음부턴 자동.
    if (x.merchant || x.raw_text) store.learnRule((x.merchant || x.raw_text).replace(/[\d.,]+.*/, "").trim(), cat);
    store.updateExpense(x.id, { category: cat });
    setEditing(false);
    refresh();
  }

  const dayShort = x.day ? x.day.slice(5) : ""; // "MM-DD"

  return (
    <li className={isUncat ? "row uncat" : "row"}>
      <span className={"badge c-" + CATEGORIES.indexOf(x.category)}>{x.category}</span>
      <span className="date-tag">{dayShort}</span>
      <span className="raw">{x.raw_text}</span>
      <span className="amt">{won(x.amount)}</span>
      <button className="mini" onClick={() => setEditing((v) => !v)}>{isUncat ? "분류" : "수정"}</button>
      <button className="mini del" onClick={() => { store.deleteExpense(x.id); refresh(); }}>삭제</button>
      {editing && (
        <div className="picker">
          {CATEGORIES.map((c) => (
            <button key={c} onClick={() => fix(c)}>{c}</button>
          ))}
        </div>
      )}
    </li>
  );
}

function CalendarTab({ expenses, refresh }) {
  // 보고 있는 월(YYYY-MM). 기본: 이번 달.
  const [viewMonth, setViewMonth] = useState(() => monthKey());
  const [selected, setSelected] = useState(null); // "YYYY-MM-DD" or null

  const [y, m] = viewMonth.split("-").map(Number);

  // 이 달의 일별 총지출 { "YYYY-MM-DD": total }
  const dayTotals = useMemo(() => {
    const t = {};
    for (const x of expenses) {
      if (x.month !== viewMonth) continue;
      const d = x.day || x.spent_at?.slice(0, 10);
      if (d) t[d] = (t[d] || 0) + x.amount;
    }
    return t;
  }, [expenses, viewMonth]);

  // 달력 그리드: 1일의 요일(0=일)부터 말일까지. KST 기준 계산(UTC 필드 사용).
  const firstDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const pad = (n) => String(n).padStart(2, "0");
  const dateKey = (d) => `${viewMonth}-${pad(d)}`;

  function shiftMonth(delta) {
    const nd = new Date(Date.UTC(y, m - 1 + delta, 1));
    setViewMonth(`${nd.getUTCFullYear()}-${pad(nd.getUTCMonth() + 1)}`);
    setSelected(null);
  }

  const monthTotal = Object.values(dayTotals).reduce((s, v) => s + v, 0);
  const selectedList = selected
    ? expenses.filter((x) => (x.day || x.spent_at?.slice(0, 10)) === selected)
    : [];

  const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

  return (
    <section>
      <div className="cal-nav">
        <button className="mini" onClick={() => shiftMonth(-1)}>‹ 이전</button>
        <span className="cal-title">{y}년 {m}월 · 총 {won(monthTotal)}</span>
        <button className="mini" onClick={() => shiftMonth(1)}>다음 ›</button>
      </div>

      <div className="cal-grid cal-head">
        {WEEKDAYS.map((w, i) => (
          <div key={w} className={"cal-wd" + (i === 0 ? " sun" : i === 6 ? " sat" : "")}>{w}</div>
        ))}
      </div>

      <div className="cal-grid">
        {cells.map((d, i) => {
          if (d === null) return <div key={"e" + i} className="cal-cell empty" />;
          const key = dateKey(d);
          const total = dayTotals[key] || 0;
          const tier = total > 0 ? tierOf(total) : -1;
          const isSel = selected === key;
          return (
            <button
              key={key}
              className={"cal-cell" + (isSel ? " sel" : "") + (total > 0 ? " has" : "")}
              onClick={() => setSelected(isSel ? null : key)}
            >
              <span className="cal-day">{d}</span>
              {tier >= 0 && <span className={"dot tier-" + tier} title={won(total)} />}
            </button>
          );
        })}
      </div>

      <ul className="legend">
        {SPEND_TIERS.map((t, i) => (
          <li key={t.key}><span className={"dot tier-" + i} /> {t.label}</li>
        ))}
      </ul>

      {selected && (
        <div className="day-detail">
          <div className="day-detail-head">
            <strong>{selected.slice(5).replace("-", "/")} 지출</strong>
            <span>{won(dayTotals[selected] || 0)}</span>
          </div>
          <ul className="list">
            {selectedList.length === 0 && <li className="empty">이 날은 지출이 없어요.</li>}
            {selectedList.map((x) => (
              <ExpenseRow key={x.id} x={x} refresh={refresh} />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function SummaryTab({ expenses, month }) {
  // 보고 있는 월 (기본: 이번 달). 이전/다음 버튼으로 지난 달 실적도 조회.
  const [viewMonth, setViewMonth] = useState(month);
  const [limit, setLimit] = useState(() => store.limitForMonth(month));

  // 월을 바꾸면 그 달의 가용 금액을 다시 불러온다.
  useEffect(() => {
    setLimit(store.limitForMonth(viewMonth));
  }, [viewMonth]);

  const isCurrent = viewMonth === month;
  const [vy, vm] = viewMonth.split("-").map(Number);

  function shiftMonth(delta) {
    const nd = new Date(Date.UTC(vy, vm - 1 + delta, 1));
    const nk = `${nd.getUTCFullYear()}-${String(nd.getUTCMonth() + 1).padStart(2, "0")}`;
    if (nk > month) return; // 이번 달 이후(미래)로는 이동하지 않음
    setViewMonth(nk);
  }

  function changeLimit(val) {
    const digits = String(val).replace(/[^\d]/g, "");
    const amount = Math.max(0, Number(digits) || 0);
    store.setMonthlyLimit(viewMonth, amount);
    setLimit(amount);
  }

  const monthRows = useMemo(() => expenses.filter((x) => x.month === viewMonth), [expenses, viewMonth]);
  const totals = useMemo(() => {
    const t = {};
    for (const x of monthRows) t[x.category] = (t[x.category] || 0) + x.amount;
    return t;
  }, [monthRows]);

  const grandTotal = monthRows.reduce((s, x) => s + x.amount, 0); // 미분류 포함
  const uncatCount = monthRows.filter((x) => x.category === UNCATEGORIZED).length;
  const remain = limit - grandTotal; // 잔액(음수면 초과)
  const usedPct = limit > 0 ? Math.min(100, Math.round((grandTotal / limit) * 100)) : 0;

  // 전월 대비 증감 (지출 기준)
  const prevTotal = useMemo(() => {
    const pm = prevMonthKey(viewMonth);
    return expenses.filter((x) => x.month === pm).reduce((s, x) => s + x.amount, 0);
  }, [expenses, viewMonth]);
  const diff = grandTotal - prevTotal;

  // 항목별 누적: 금액 큰 순으로 나열. 바 길이는 '가장 많이 쓴 항목' 대비 비율.
  const cats = CATEGORIES.map((c) => ({ c, spent: totals[c] || 0 })).filter((x) => x.spent > 0);
  cats.sort((a, b) => b.spent - a.spent);
  const maxSpent = cats.length ? cats[0].spent : 0;

  return (
    <section>
      {/* 월 이동 (지난 달 실적 조회) */}
      <div className="cal-nav">
        <button className="mini" onClick={() => shiftMonth(-1)}>‹ 이전 달</button>
        <span className="cal-title">
          {vy}년 {vm}월{isCurrent && <span className="now-badge">이번 달</span>}
        </span>
        <button className="mini" onClick={() => shiftMonth(1)} disabled={isCurrent}>다음 달 ›</button>
      </div>

      {/* 가용 금액 입력 */}
      <div className="limit-card">
        <label htmlFor="monthLimit">가용 금액</label>
        <div className="limit-input">
          <input
            id="monthLimit"
            type="text"
            inputMode="numeric"
            value={limit ? limit.toLocaleString("ko-KR") : ""}
            placeholder="예: 2,000,000"
            onChange={(e) => changeLimit(e.target.value)}
          />
          <span className="unit">원</span>
        </div>
      </div>

      {/* 가용 / 지출 / 잔액 요약 */}
      <div className="summary-3">
        <div className="s3-item">
          <div className="s3-label">가용 금액</div>
          <div className="s3-val">{won(limit)}</div>
        </div>
        <div className="s3-item">
          <div className="s3-label">지출</div>
          <div className="s3-val spend">{won(grandTotal)}</div>
        </div>
        <div className="s3-item">
          <div className="s3-label">{remain < 0 ? "초과" : "잔액"}</div>
          <div className={"s3-val " + (remain < 0 ? "over" : "left")}>
            {won(Math.abs(remain))}
          </div>
        </div>
      </div>

      {limit > 0 && (
        <div className="limit-bar">
          <div className={"limit-fill" + (remain < 0 ? " over" : "")} style={{ width: usedPct + "%" }} />
        </div>
      )}

      {prevTotal > 0 && (
        <div className="hint mom">
          전월 {won(prevTotal)} 대비{" "}
          <span className={diff > 0 ? "up" : diff < 0 ? "down" : ""}>
            {diff > 0 ? "▲ " : diff < 0 ? "▼ " : "± "}
            {won(Math.abs(diff))} ({diff >= 0 ? "+" : "-"}
            {Math.round((Math.abs(diff) / prevTotal) * 100)}%)
          </span>
        </div>
      )}

      {uncatCount > 0 && (
        <div className="nudge">미분류 {uncatCount}건 — 입력 탭에서 분류하면 항목 집계가 정확해져요.</div>
      )}

      {/* 항목별 누적 금액 */}
      <h3 className="sec-title">항목별 지출</h3>
      <ul className="bars">
        {cats.length === 0 && <li className="empty">이 달엔 지출 내역이 없어요.</li>}
        {cats.map(({ c, spent }) => {
          const pct = maxSpent > 0 ? Math.round((spent / maxSpent) * 100) : 0;
          const share = grandTotal > 0 ? Math.round((spent / grandTotal) * 100) : 0;
          return (
            <li key={c}>
              <div className="bar-head">
                <span className={"badge c-" + CATEGORIES.indexOf(c)}>{c}</span>
                <span>{won(spent)} <span className="share">({share}%)</span></span>
              </div>
              <div className="bar"><div className={"fill c-fill-" + CATEGORIES.indexOf(c)} style={{ width: pct + "%" }} /></div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function DataTab({ expenses, refresh, onBackup }) {
  const [msg, setMsg] = useState("");
  const [paste, setPaste] = useState("");

  // 모바일: 공유 시트로 카톡/드라이브에 바로 전송 (미지원 시 파일 다운로드).
  async function shareNow() {
    const ok = await onBackup();
    setMsg(ok ? "백업을 공유했어요. 카톡 '나에게'나 드라이브에 저장해 두세요." : "백업이 취소됐어요.");
  }

  function download() {
    const json = store.exportAll();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const today = dayKey();
    a.href = url;
    a.download = `가계부백업_${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
    store.markBackup(store.loadExpenses().length);
    setMsg("백업 파일을 내려받았어요.");
  }

  async function copyClipboard() {
    try {
      await navigator.clipboard.writeText(store.exportAll());
      store.markBackup(store.loadExpenses().length);
      setMsg("백업 데이터를 클립보드에 복사했어요. 다른 주소 탭의 '붙여넣기'에 붙이세요.");
    } catch {
      setMsg("클립보드 복사 실패 — 파일 내보내기를 쓰세요.");
    }
  }

  function importText(text) {
    const r = store.importAll(text, "merge");
    if (!r.ok) { setMsg("가져오기 실패: " + r.error); return; }
    setMsg(`가져오기 완료 — 지출 ${r.expenses}건 추가(병합).`);
    setPaste("");
    refresh();
  }

  function onFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => importText(String(reader.result));
    reader.readAsText(f);
    e.target.value = "";
  }

  return (
    <section className="data-tab">
      <div className="notice">
        ⚠ 데이터는 접속 <b>주소별로 따로</b> 저장돼요(localhost ↔ 127.0.0.1).
        예전 주소의 데이터가 안 보이면, 그 주소에서 <b>내보내기</b> 후 이 주소에서 <b>가져오기</b> 하세요.
      </div>

      <h3>내보내기 (백업)</h3>
      <p className="hint">현재 이 주소에 저장된 지출 {expenses.length}건. 폰에서는 <b>지금 백업</b>으로 카톡·드라이브에 바로 보낼 수 있어요.</p>
      <div className="data-btns">
        <button onClick={shareNow}>지금 백업 (카톡/드라이브)</button>
        <button onClick={download}>파일로 내보내기</button>
        <button onClick={copyClipboard}>클립보드에 복사</button>
      </div>

      <h3>가져오기 (복원)</h3>
      <p className="hint">백업 파일을 고르거나, 복사한 내용을 아래에 붙여넣고 '가져오기'.</p>
      <div className="data-btns">
        <label className="file-btn">
          파일 선택
          <input type="file" accept="application/json,.json" onChange={onFile} hidden />
        </label>
      </div>
      <textarea
        className="paste-area"
        placeholder='여기에 백업 JSON 붙여넣기 ( {"_app":"gagyebu", ... } )'
        value={paste}
        onChange={(e) => setPaste(e.target.value)}
      />
      <div className="data-btns">
        <button disabled={!paste.trim()} onClick={() => importText(paste)}>붙여넣은 내용 가져오기</button>
      </div>

      {msg && <div className="data-msg">{msg}</div>}
    </section>
  );
}
