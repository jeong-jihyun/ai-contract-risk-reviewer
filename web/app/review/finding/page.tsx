"use client";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { loadCurrent, toggleChecked, type CurrentReview } from "@/lib/store";
import { rangesFor, pieces } from "@/lib/highlight";
import { SUGGEST } from "@/lib/suggest";
import { HighIcon, MediumIcon, InfoIcon } from "@/components/Icons";
import AiPanel from "@/components/AiPanel";
import "../result/result.css";
import "./finding.css";

const LV = {
  높음: { cls: "high", Icon: HighIcon },
  중간: { cls: "medium", Icon: MediumIcon },
  참고: { cls: "info", Icon: InfoIcon },
} as const;

function Detail() {
  const router = useRouter();
  const sp = useSearchParams();
  const i = Math.max(0, parseInt(sp.get("i") || "0", 10) || 0);
  const [cur, setCur] = useState<CurrentReview | null | undefined>(undefined);
  const [checked, setChecked] = useState<number[]>([]);
  const [toast, setToast] = useState("");
  const [showAll, setShowAll] = useState(false);
  const allRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const c = loadCurrent();
    setCur(c);
    setChecked(c?.checked || []);
  }, []);
  useEffect(() => {
    setShowAll(false);
    window.scrollTo({ top: 0 });
  }, [i]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 2000);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (showAll) allRef.current?.querySelector(".here")?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [showAll]);

  const f = cur?.result.findings[i];
  const clause = useMemo(() => cur?.result.clauses.find((c) => c.no === f?.clause && f && rangesFor(f, c.text).length) ?? cur?.result.clauses.find((c) => c.no === f?.clause), [cur, f]);

  if (cur === undefined) return null;
  if (!cur || !f || !clause)
    return (
      <div className="card placeholder">
        <p className="muted">항목을 찾지 못했어요. 탭을 닫으면 방금 결과가 사라져요.</p>
        <Link href="/review/result" className="btn-small" style={{ marginTop: 12 }}>결과로 돌아가기</Link>
      </div>
    );

  const total = cur.result.findings.length;
  const { cls, Icon } = LV[f.level];
  const parts = pieces(clause.text, rangesFor(f, clause.text));
  const suggest = SUGGEST[f.ruleId];
  const isChecked = checked.includes(i);

  async function copy(text: string, msg: string) {
    try {
      await navigator.clipboard.writeText(text);
      setToast(msg);
    } catch {
      setToast("복사하지 못했어요. 길게 눌러 직접 복사해 주세요.");
    }
  }

  // 원문 전체에서 이 조항 위치
  const full = cur.text.replace(/\r\n/g, "\n");
  const at = full.indexOf(clause.text);

  return (
    <>
      <div className="detail-nav">
        <Link href="/review/result" className="back">← 결과 목록</Link>
        <span className="muted">{i + 1} / {total}</span>
      </div>

      <span className={`chip chip-${cls}`}><Icon /> {f.level}</span>
      <h1 style={{ marginTop: 10 }}>{f.clause} {f.title}</h1>
      <p className="muted">{clause.title}</p>

      <div className="section-head"><h2>계약서 원문</h2></div>
      <div className="clause-text">
        {parts.map((p, k) => (p.on ? <mark key={k}>{p.t}</mark> : <span key={k}>{p.t}</span>))}
      </div>
      {f.snippet === "" && <p className="hint">숫자 기준(예시)을 넘는 부분을 강조했어요.</p>}

      <div className="section-head"><h2>왜 주의해야 하나요</h2></div>
      <div className="card explain"><p>{f.why}</p></div>

      <div className="section-head">
        <h2>상대방에게 물어볼 질문</h2>
        <button className="btn-small" onClick={() => copy(`(${f.clause} ${f.title}) ${f.ask}`, "질문을 복사했어요.")}>복사</button>
      </div>
      <div className="card ask"><p>{f.ask}</p></div>

      {suggest && (
        <>
          <div className="section-head">
            <h2>고쳐 쓸 문구 예시</h2>
            <button className="btn-small" onClick={() => copy(suggest, "문구 예시를 복사했어요. ○ 자리를 채워 쓰세요.")}>복사</button>
          </div>
          <div className="card suggest">
            <p>{suggest}</p>
            <p className="hint">협의할 때 참고하는 예시예요. 법률 검토를 받은 문구가 아니며, ○ 자리는 상황에 맞게 채워 쓰세요.</p>
          </div>
        </>
      )}

      <AiPanel cur={cur} setCur={setCur} f={f} i={i} clause={clause} onToast={setToast} />

      <button className={`check-btn${isChecked ? " on" : ""}`} aria-pressed={isChecked}
        onClick={() => { const c = toggleChecked(i); setChecked(c); setToast(c.includes(i) ? "확인함으로 표시했어요." : "표시를 지웠어요."); }}>
        <span className="box" aria-hidden>{isChecked ? "✓" : ""}</span>
        {isChecked ? "상대방과 확인했어요" : "상대방과 확인했으면 눌러 주세요"}
      </button>

      <button className="toggle-all" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}>
        {showAll ? "원문 전체 접기 ▲" : "원문 전체에서 이 조항 보기 ▼"}
      </button>
      {showAll && (
        <div className="full-text" ref={allRef}>
          {at >= 0 ? (
            <>
              <span>{full.slice(0, at)}</span>
              <span className="here">{full.slice(at, at + clause.text.length)}</span>
              <span>{full.slice(at + clause.text.length)}</span>
            </>
          ) : full}
        </div>
      )}

      <div className="pager">
        <button className="btn-small ghost" disabled={i === 0} onClick={() => router.push(`/review/finding?i=${i - 1}`)}>← 이전</button>
        <button className="btn-small" disabled={i >= total - 1} onClick={() => router.push(`/review/finding?i=${i + 1}`)}>다음 →</button>
      </div>

      <div className="disclaimer" role="note">
        <strong>법률 자문 아님 · 전문가 확인 필요</strong>
        규칙으로 찾은 문구예요. 계약 전체 맥락과 법령은 판단하지 않아요.
      </div>

      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}

export default function FindingPage() {
  return (
    <Suspense fallback={null}>
      <Detail />
    </Suspense>
  );
}
