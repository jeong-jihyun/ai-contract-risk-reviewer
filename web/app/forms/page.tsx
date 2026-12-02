"use client";
import { useEffect, useState } from "react";
import "./forms.css";

interface FormItem { source: string; name: string; law: string; org: string; kind: string; date: string; hwp?: string; pdf?: string; view?: string }

/** 자주 찾는 표준계약서 — 법제처 별표·서식 검색어 */
const PRESETS = [
  { label: "주택 임대차", q: "주택임대차" },
  { label: "상가 임대차", q: "상가건물 임대차" },
  { label: "근로계약", q: "근로계약서" },
  { label: "하도급", q: "하도급" },
  { label: "용역", q: "용역계약" },
  { label: "소프트웨어", q: "소프트웨어" },
  { label: "예술인·방송", q: "표준계약서" },
  { label: "가맹·대리점", q: "가맹" },
  { label: "건설공사", q: "공사계약" },
  { label: "부동산 매매", q: "매매계약서" },
];

const fmtDate = (d: string) => (/^\d{8}$/.test(d) ? `${d.slice(0, 4)}.${Number(d.slice(4, 6))}.${Number(d.slice(6))}` : d);

export default function FormsPage() {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<FormItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [ready, setReady] = useState<boolean | null>(null);
  const [onlyContract, setOnlyContract] = useState(true);

  useEffect(() => {
    fetch("/api/forms?status=1").then((r) => r.json()).then((j) => setReady(!!j.ready)).catch(() => setReady(false));
  }, []);

  async function run(query: string) {
    const k = query.trim();
    if (!k || busy) return;
    setQ(k);
    setBusy(true);
    setErr("");
    try {
      const r = await fetch(`/api/forms?q=${encodeURIComponent(k)}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.message || `찾지 못했어요. (${r.status})`);
      setItems(j.items);
      setTotal(j.total);
    } catch (e) {
      setErr((e as Error).message);
      setItems(null);
    } finally {
      setBusy(false);
    }
  }

  const shown = (items || []).filter((x) => !onlyContract || /계약/.test(x.name));

  return (
    <>
      <div className="eyebrow">Standard forms</div>
      <h1>표준계약서 찾기</h1>
      <p className="muted">법제처 국가법령정보의 법령·고시 별표·서식에서 표준계약서를 찾아 한글(HWP)·PDF로 받아요.</p>

      {ready === false && (
        <div className="notice warn" style={{ display: "block" }}>법제처 검색이 아직 설정되지 않았어요. 설정이 끝나면 바로 쓸 수 있어요.</div>
      )}

      <form className="search-row" onSubmit={(e) => { e.preventDefault(); run(q); }}>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="예: 임대차, 근로, 하도급" aria-label="표준계약서 검색" enterKeyHint="search" />
        <button className="btn-small strong" type="submit" disabled={busy || !q.trim()}>찾기</button>
      </form>

      <p className="set-label" style={{ marginTop: 14 }}>자주 찾는 표준계약서</p>
      <div className="chips">
        {PRESETS.map((p) => (
          <button key={p.q} className={q === p.q ? "on" : ""} onClick={() => run(p.q)} disabled={busy}>{p.label}</button>
        ))}
      </div>

      {busy && (
        <div className="ai-loading" role="status"><div className="bar indeterminate"><span /></div><p className="hint">법제처에서 찾는 중…</p></div>
      )}
      {err && <p className="error" role="alert">{err}</p>}

      {items && !busy && (
        <>
          <div className="section-head">
            <h2>찾은 양식 {shown.length}건</h2>
            <label className="mini-check"><input type="checkbox" checked={onlyContract} onChange={(e) => setOnlyContract(e.target.checked)} /> 계약서만</label>
          </div>
          {total > items.length && <p className="hint" style={{ margin: "-6px 2px 10px" }}>전체 {total}건 중 앞부분이에요. 더 자세한 이름으로 찾아보세요.</p>}
          {shown.length === 0 && <p className="empty">찾은 양식이 없어요. 다른 낱말로 찾거나 '계약서만'을 꺼 보세요.</p>}
          {shown.map((f, i) => (
            <div className="form-card" key={i}>
              <span className={`src ${f.source === "법령" ? "law" : "adm"}`}>{f.source}{f.kind ? ` · ${f.kind}` : ""}</span>
              <h3>{f.name}</h3>
              <p className="muted">{f.law}</p>
              <p className="hint">{[f.org, fmtDate(f.date)].filter(Boolean).join(" · ")}</p>
              <div className="tool-row" style={{ marginTop: 8 }}>
                {f.hwp && <a className="btn-small" href={f.hwp} target="_blank" rel="noopener noreferrer">한글(HWP) 받기</a>}
                {f.pdf && <a className="btn-small" href={f.pdf} target="_blank" rel="noopener noreferrer">PDF 받기</a>}
                {f.view && <a className="btn-small ghost" href={f.view} target="_blank" rel="noopener" referrerPolicy="origin">법제처에서 보기</a>}
              </div>
            </div>
          ))}
        </>
      )}

      <div className="disclaimer" role="note">
        <strong>출처 · 법제처 국가법령정보센터</strong>
        양식은 법제처가 공개한 원본으로 연결돼요. 내 상황에 맞는지는 소관 부처 안내나 전문가에게 확인하세요.
      </div>
    </>
  );
}
