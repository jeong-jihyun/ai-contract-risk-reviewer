"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { review } from "@/lib/engine";
import { saveCurrent, loadCurrent, saveCompare, savePendingStd, saveFill } from "@/lib/store";
import "./forms.css";

const MAX_TEXT = 50000;
const seqOf = (u?: string) => { try { return u ? new URL(u).searchParams.get("flSeq") : null; } catch { return null; } };

/** 표준계약서 파일을 받아 글자로 바꿈: 한글(HWP)을 먼저, 안 되면 PDF */
async function formText(f: { hwp?: string; pdf?: string; name: string }, step: (m: string) => void): Promise<string> {
  let lastErr = "";
  const hs = seqOf(f.hwp);
  if (hs) {
    step("한글(HWP) 파일을 받아 글자를 꺼내는 중…");
    const r = await fetch(`/api/forms/file?seq=${hs}&type=hwp`).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok && j.text) return j.text as string;
    lastErr = j.message || "한글 파일을 읽지 못했어요.";
  }
  const ps = seqOf(f.pdf);
  if (ps) {
    step("PDF를 받는 중…");
    const r = await fetch(`/api/forms/file?seq=${ps}&type=pdf`).catch(() => null);
    if (r?.ok) {
      const blob = await r.blob();
      const { extractFiles } = await import("@/lib/extract");
      const out = await extractFiles([new File([blob], `${f.name}.pdf`, { type: "application/pdf" })], (p) => step(`${p.label} ${p.total ? `${p.done}/${p.total}` : ""}`.trim()));
      if (out.text.trim()) return out.text;
      lastErr = "PDF에서 글자를 찾지 못했어요.";
    } else {
      const j = r ? await r.json().catch(() => ({})) : {};
      lastErr = j.message || "PDF를 받지 못했어요.";
    }
  }
  throw new Error(lastErr || "이 양식은 받을 파일이 없어요.");
}

interface FormItem { source: string; name: string; law: string; org: string; kind: string; date: string; hwp?: string; pdf?: string; view?: string }

/** 분야별 표준계약서 — 법제처 별표·서식 검색어 (2026-12-02 실제 결과로 확인한 것만) */
const CATEGORIES = [
  { name: "부동산·임대차", topics: [
    { label: "표준임대차계약서", q: "표준임대차계약서" }, { label: "주택 임대차", q: "주택임대차" },
    { label: "분양 계약", q: "분양계약" }, { label: "토지 임대", q: "토지임대" }, { label: "부동산 매매", q: "부동산 매매" } ] },
  { name: "근로·고용", topics: [
    { label: "표준근로계약서", q: "표준근로계약서" }, { label: "기간제 근로", q: "기간제근로자" },
    { label: "계절 근로", q: "계절근로" }, { label: "연습생", q: "연습생" } ] },
  { name: "용역·IT", topics: [
    { label: "용역 표준계약서", q: "용역표준계약서" }, { label: "소프트웨어", q: "소프트웨어" },
    { label: "기술이전", q: "기술이전" }, { label: "연구개발 기술실시", q: "연구개발" } ] },
  { name: "건설·공사", topics: [
    { label: "공사 도급", q: "공사도급" }, { label: "하도급", q: "하도급" }, { label: "전기공사", q: "전기공사" } ] },
  { name: "문화·예술", topics: [
    { label: "방송·영상 출연", q: "출연표준계약서" }, { label: "공연예술", q: "공연예술" }, { label: "출판", q: "출판" },
    { label: "방송작가", q: "방송작가" }, { label: "웹툰", q: "웹툰" } ] },
  { name: "구매·판매", topics: [
    { label: "물품 구매", q: "물품구매" }, { label: "위탁 판매", q: "위탁판매" }, { label: "대리점", q: "대리점" },
    { label: "농산물 포전매매", q: "포전매매" }, { label: "축산 계열화", q: "축산계열화" } ] },
];

/** 이름이 '계약서'인 서식만 (신고서·통보서·보고서 같은 행정 서식 제외) */
const isContract = (name: string) => /계약서|약정서|협약서/.test(name) && !/신고|통보|통지서|보고서|신청서|요청서|요구서|증명서|필증|확인서|권유서|대장|명세서|목록/.test(name);

const fmtDate = (d: string) => (/^\d{8}$/.test(d) ? `${d.slice(0, 4)}.${Number(d.slice(4, 6))}.${Number(d.slice(6))}` : d);

export default function FormsPage() {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<FormItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [ready, setReady] = useState<boolean | null>(null);
  const [onlyContract, setOnlyContract] = useState(true);
  const [cat, setCat] = useState(0);
  const [working, setWorking] = useState<number | null>(null);
  const [step, setStep] = useState("");
  const [cardErr, setCardErr] = useState<{ i: number; msg: string } | null>(null);
  const router = useRouter();
  /** 검토 결과 화면에서 [표준계약서와 비교]로 들어온 경우: 지금 내 계약서와 비교할 서식을 고르는 중 */
  const [mine, setMine] = useState<{ title: string; text: string } | null>(null);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("with") !== "current") return;
    const c = loadCurrent();
    if (c) setMine({ title: c.title, text: c.text });
  }, []);

  async function fillForm(f: FormItem, i: number) {
    if (working !== null) return;
    setWorking(i);
    setCardErr(null);
    setStep("준비하는 중…");
    try {
      const text = (await formText(f, setStep)).slice(0, MAX_TEXT);
      if (!saveFill({ title: f.name.slice(0, 80), text, values: {}, checks: {} })) throw new Error("폰 저장 공간이 부족해요.");
      router.push("/fill");
    } catch (e) {
      setCardErr({ i, msg: (e as Error).message });
      setWorking(null);
    }
  }

  async function compareForm(f: FormItem, i: number) {
    if (working !== null) return;
    setWorking(i);
    setCardErr(null);
    setStep("준비하는 중…");
    try {
      const text = (await formText(f, setStep)).slice(0, MAX_TEXT);
      const stdTitle = f.name.slice(0, 80);
      if (mine) {
        if (!saveCompare({ mineTitle: mine.title, mineText: mine.text, stdTitle, stdText: text })) throw new Error("폰 저장 공간이 부족해요.");
        router.push("/compare");
      } else {
        if (!savePendingStd({ title: stdTitle, text })) throw new Error("폰 저장 공간이 부족해요.");
        router.push("/compare/pick");
      }
    } catch (e) {
      setCardErr({ i, msg: (e as Error).message });
      setWorking(null);
    }
  }

  async function reviewForm(f: FormItem, i: number) {
    if (working !== null) return;
    setWorking(i);
    setCardErr(null);
    setStep("준비하는 중…");
    try {
      const text = (await formText(f, setStep)).slice(0, MAX_TEXT);
      setStep("검토하는 중…");
      const ok = saveCurrent({ title: `[표준] ${f.name}`.slice(0, 80), text, result: review(text), createdAt: Date.now() });
      if (!ok) throw new Error("폰 저장 공간이 부족해요. 기록 탭에서 오래된 기록을 지워 주세요.");
      router.push("/review/result");
    } catch (e) {
      setCardErr({ i, msg: (e as Error).message });
      setWorking(null);
    }
  }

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

  const shown = (items || []).filter((x) => !onlyContract || isContract(x.name));

  return (
    <>
      <div className="eyebrow">Standard forms</div>
      <h1>표준계약서 찾기</h1>
      <p className="muted">법제처 국가법령정보의 법령·고시 별표·서식에서 표준계약서를 찾아 빈칸을 채워 쓰거나, 바로 검토해요.</p>

      {mine && (
        <div className="notice" role="status">
          <b>{mine.title}</b>와 비교할 표준계약서를 골라 주세요. 카드의 [이 서식과 비교하기]를 누르면 돼요.
        </div>
      )}

      {ready === false && (
        <div className="notice warn" style={{ display: "block" }}>법제처 검색이 아직 설정되지 않았어요. 설정이 끝나면 바로 쓸 수 있어요.</div>
      )}

      <form className="search-row" onSubmit={(e) => { e.preventDefault(); run(q); }}>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="예: 임대차, 근로, 하도급" aria-label="표준계약서 검색" enterKeyHint="search" />
        <button className="btn-small strong" type="submit" disabled={busy || !q.trim()}>찾기</button>
      </form>

      <p className="set-label" style={{ marginTop: 16 }}>분야별로 고르기</p>
      <div className="cat-grid" role="tablist" aria-label="분야">
        {CATEGORIES.map((c, ci) => (
          <button key={c.name} role="tab" aria-selected={cat === ci} className={cat === ci ? "on" : ""} onClick={() => setCat(ci)}>
            {c.name}<span>{c.topics.length}가지</span>
          </button>
        ))}
      </div>
      <div className="chips" style={{ marginTop: 10 }}>
        {CATEGORIES[cat].topics.map((p) => (
          <button key={p.q} className={q === p.q ? "on" : ""} onClick={() => run(p.q)} disabled={busy}>{p.label}</button>
        ))}
      </div>
      <p className="hint" style={{ marginTop: 8 }}>가맹·상가건물 임대차 표준계약서는 법제처 법령·고시 서식에 없어 여기서는 찾을 수 없어요(공정거래위원회·법무부가 따로 공개).</p>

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
          <div className="grid-2">
          {shown.map((f, i) => (
            <div className="form-card" key={i}>
              <span className={`src ${f.source === "법령" ? "law" : "adm"}`}>{f.source}{f.kind ? ` · ${f.kind}` : ""}</span>
              <h3>{f.name}</h3>
              <p className="muted">{f.law}</p>
              <p className="hint">{[f.org, fmtDate(f.date)].filter(Boolean).join(" · ")}</p>
              {(f.hwp || f.pdf) && (mine ? (
                <button className="btn-review" onClick={() => compareForm(f, i)} disabled={working !== null} aria-busy={working === i}>
                  {working === i ? "가져오는 중…" : "이 서식과 비교하기"}
                </button>
              ) : (
                <div className="review-row three">
                  <button className="btn-review" onClick={() => fillForm(f, i)} disabled={working !== null} aria-busy={working === i}>
                    {working === i ? "가져오는 중…" : "채워 쓰기"}
                  </button>
                  <button className="btn-review ghost" onClick={() => reviewForm(f, i)} disabled={working !== null}>검토하기</button>
                  <button className="btn-review ghost" onClick={() => compareForm(f, i)} disabled={working !== null}>내 것과 비교</button>
                </div>
              ))}
              {working === i && (
                <div className="ai-loading" role="status"><div className="bar indeterminate"><span /></div><p className="hint">{step}</p></div>
              )}
              {cardErr?.i === i && <p className="error" role="alert">{cardErr.msg}</p>}
              <div className="tool-row" style={{ marginTop: 8 }}>
                {f.hwp && <a className="btn-small" href={f.hwp} target="_blank" rel="noopener noreferrer">한글(HWP) 받기</a>}
                {f.pdf && <a className="btn-small" href={f.pdf} target="_blank" rel="noopener noreferrer">PDF 받기</a>}
                {f.view && <a className="btn-small ghost" href={f.view} target="_blank" rel="noopener" referrerPolicy="origin">법제처에서 보기</a>}
              </div>
            </div>
          ))}
          </div>
        </>
      )}

      <div className="disclaimer" role="note">
        <strong>출처 · 법제처 국가법령정보센터</strong>
        양식은 법제처가 공개한 원본으로 연결돼요. 내 상황에 맞는지는 소관 부처 안내나 전문가에게 확인하세요.
      </div>
    </>
  );
}
