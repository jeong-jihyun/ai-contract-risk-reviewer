"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { loadCurrent, type CurrentReview } from "@/lib/store";
import { reportText, fmt } from "@/lib/report";
import { SUGGEST } from "@/lib/suggest";
import { RULE_VERSION } from "@/lib/engine";
import MailForm from "@/components/MailForm";
import "./report.css";

export default function ReportPage() {
  const [cur, setCur] = useState<CurrentReview | null | undefined>(undefined);
  const [withAi, setWithAi] = useState(true);
  const [mailOpen, setMailOpen] = useState(false);
  const [toast, setToast] = useState("");
  useEffect(() => setCur(loadCurrent()), []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 2200);
    return () => clearTimeout(id);
  }, [toast]);

  if (cur === undefined) return null;
  if (!cur)
    return (
      <div className="card placeholder">
        <p className="muted">보고서로 만들 검토가 없어요.</p>
        <Link href="/history" className="btn-small" style={{ marginTop: 12 }}>기록에서 고르기</Link>
      </div>
    );

  const r = cur.result;
  const hasAi = !!cur.ai && Object.keys(cur.ai).length > 0;
  const text = reportText(cur, withAi);

  async function copy() {
    try { await navigator.clipboard.writeText(text); setToast("보고서 글을 복사했어요."); } catch { setToast("복사하지 못했어요."); }
  }
  async function share() {
    if (navigator.share) { try { await navigator.share({ title: `${cur!.title} 검토 보고서`, text }); } catch { /* 취소 */ } }
    else copy();
  }

  return (
    <>
      <div className="no-print">
        <div className="detail-nav-r">
          <Link href="/review/result" className="back">← 결과로</Link>
        </div>
        <div className="report-actions">
          <button className="btn-primary" onClick={() => window.print()}>PDF로 저장 · 인쇄</button>
          <div className="tool-row" style={{ marginTop: 8 }}>
            <button className="btn-small" onClick={copy}>글 복사</button>
            <button className="btn-small" onClick={share}>공유(카톡 등)</button>
            <button className="btn-small strong" onClick={() => setMailOpen((v) => !v)}>메일로 보내기</button>
          </div>
          {hasAi && (
            <label className="check" style={{ marginTop: 6 }}>
              <input type="checkbox" checked={withAi} onChange={(e) => setWithAi(e.target.checked)} />
              <span>받아 둔 AI 해설도 보고서에 넣기</span>
            </label>
          )}
          {mailOpen && <MailForm subject={`[검토 보고서] ${cur.title}`} body={text} onToast={setToast} />}
          <p className="hint">PDF는 인쇄 창에서 [PDF로 저장]을 고르세요. 보고서는 이 폰 안에서만 만들어요.</p>
        </div>
      </div>

      <article className="report">
        <header className="rp-head">
          <p className="rp-brand">ClearClause · 계약서 주의 조항 검토 보고서</p>
          <h1>{cur.title}</h1>
          <p className="rp-meta">검토일 {fmt(cur.createdAt)} · 조항 {r.clauses.length}개{cur.side && cur.side !== "모름" ? ` · 내 입장 ${cur.side}` : ""} · 규칙 {RULE_VERSION}</p>
          <table className="rp-sum">
            <tbody><tr>
              <td><b className="lv-high">▲ 높음 {r.counts["높음"]}</b></td>
              <td><b className="lv-medium">! 중간 {r.counts["중간"]}</b></td>
              <td><b className="lv-info">i 참고 {r.counts["참고"]}</b></td>
              <td>확인 {cur.checked?.length || 0}/{r.findings.length}</td>
            </tr></tbody>
          </table>
        </header>

        {!r.findings.length && <p className="rp-none">현재 규칙에서 발견된 항목이 없어요. 안전하다는 뜻은 아니며, 규칙에 없는 위험이 있을 수 있어요.</p>}

        {r.findings.map((f, i) => {
          const ai = withAi ? cur.ai?.[i] : undefined;
          return (
            <section className="rp-item" key={i}>
              <h2><span className={`rp-lv lv-${f.level === "높음" ? "high" : f.level === "중간" ? "medium" : "info"}`}>[{f.level}]</span> {i + 1}. {f.clause} {f.title}{cur.checked?.includes(i) ? <span className="rp-done"> ✓ 확인함</span> : null}</h2>
              {f.snippet && <p className="rp-quote">“{f.snippet}”</p>}
              <p><b>쉬운 설명</b> {f.why}</p>
              <p><b>물어볼 것</b> {f.ask}</p>
              {ai ? (
                <>
                  <p><b>AI 풀이</b> {ai.plain}</p>
                  {ai.risks.length > 0 && <ul>{ai.risks.map((x, k) => <li key={k}>{x}</li>)}</ul>}
                  {ai.rewrites.map((x, k) => <p key={k} className="rp-rewrite"><b>고쳐 쓸 문구(AI)</b> {x}</p>)}
                </>
              ) : SUGGEST[f.ruleId] ? <p className="rp-rewrite"><b>고쳐 쓸 문구(예시)</b> {SUGGEST[f.ruleId]}</p> : null}
            </section>
          );
        })}

        {r.missing.length > 0 && <p className="rp-missing"><b>빠진 것처럼 보이는 내용</b> {r.missing.join(", ")}</p>}

        <footer className="rp-foot">
          ※ 법률 자문이 아닙니다. 규칙으로 문구를 찾은 검토 보조 정보이며 놓치는 부분이 있을 수 있어요. 중요한 계약은 변호사 등 전문가에게 확인하세요.
          기준 수치(위약금 30%, 대금 60일)와 문구 예시는 법률 검토를 받지 않았어요.{withAi && hasAi ? " AI 해설은 틀릴 수 있어요." : ""}
        </footer>
      </article>

      {toast && <div className="toast no-print" role="status">{toast}</div>}
    </>
  );
}
