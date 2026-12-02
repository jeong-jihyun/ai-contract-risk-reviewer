"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { review, RULE_VERSION, type ReviewResult } from "@/lib/engine";
import { SAMPLE_CONTRACT } from "@/lib/sample";
import { HighIcon, MediumIcon, InfoIcon } from "@/components/Icons";

const LV = {
  높음: { cls: "chip-high", Icon: HighIcon },
  중간: { cls: "chip-medium", Icon: MediumIcon },
  참고: { cls: "chip-info", Icon: InfoIcon },
} as const;

/** 2단계 점검 화면 — 3~5단계에서 실제 검토·결과 화면으로 바뀝니다. */
export default function EngineCheck() {
  const [text, setText] = useState(SAMPLE_CONTRACT);
  const { result, ms } = useMemo<{ result: ReviewResult | string; ms: number }>(() => {
    const t0 = performance.now();
    try {
      const r = review(text);
      return { result: r, ms: performance.now() - t0 };
    } catch (e) {
      return { result: (e as Error).message, ms: 0 };
    }
  }, [text]);

  return (
    <>
      <div className="eyebrow">Engine check · 2단계</div>
      <h1>규칙 엔진 점검</h1>
      <p className="muted">
        아래 글은 이 폰 브라우저 안에서만 검사돼요. 서버로 보내지 않아요. 글을 고치면 바로 다시 검사합니다.
      </p>

      <div className="field">
        <label htmlFor="t">계약서 내용 (샘플 · 가짜 내용)</label>
        <textarea id="t" value={text} onChange={(e) => setText(e.target.value)} rows={9} />
      </div>

      {typeof result === "string" ? (
        <div className="notice">{result}</div>
      ) : (
        <>
          <div className="stats">
            {(["높음", "중간", "참고"] as const).map((lv) => {
              const { cls, Icon } = LV[lv];
              return (
                <div className="stat" key={lv}>
                  <span className={`chip ${cls}`}><Icon /> {lv}</span>
                  <b>{result.counts[lv]}</b>
                </div>
              );
            })}
          </div>
          <p className="muted" style={{ margin: "10px 2px" }}>
            조항 {result.clauses.length}개 · 규칙 {RULE_VERSION} · {ms.toFixed(1)}ms
          </p>

          {result.findings.map((f, i) => {
            const { cls, Icon } = LV[f.level];
            return (
              <div className="card" key={i}>
                <span className={`chip ${cls}`}><Icon /> {f.level}</span>
                <p style={{ fontWeight: 700, marginTop: 8 }}>{f.clause} · {f.title}</p>
                {f.snippet && <p className="muted">“{f.snippet}”</p>}
                <p style={{ fontSize: 14, marginTop: 4 }}>{f.why}</p>
              </div>
            );
          })}
          {!result.findings.length && (
            <div className="card muted">현재 규칙에서 발견된 항목이 없어요. 다른 위험이 있을 수 있어요.</div>
          )}
          {result.missing.length > 0 && (
            <div className="notice">빠진 것처럼 보이는 내용: {result.missing.join(", ")}</div>
          )}
        </>
      )}

      <div className="disclaimer" role="note">
        <strong>법률 자문 아님 · 전문가 확인 필요</strong>
        기준 수치(위약금 30%, 대금 60일)와 문구 목록은 예시이며 변호사 검토를 받지 않았어요.
      </div>
      <Link href="/" className="btn-small">홈으로</Link>
    </>
  );
}
