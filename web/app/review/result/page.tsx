"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { loadCurrent, type CurrentReview } from "@/lib/store";

/** 3단계 임시 결과 확인 — 5단계에서 진행 표시·결과 요약 화면으로 바뀝니다. */
export default function ResultStub() {
  const [cur, setCur] = useState<CurrentReview | null | undefined>(undefined);
  useEffect(() => setCur(loadCurrent()), []);

  if (cur === undefined) return null;
  if (!cur)
    return (
      <div className="card placeholder">
        <p className="muted">검토한 내용이 없어요.</p>
        <Link href="/review" className="btn-small" style={{ marginTop: 12 }}>검토하러 가기</Link>
      </div>
    );

  const c = cur.result.counts;
  return (
    <>
      <div className="eyebrow">Review report</div>
      <h1>검토를 마쳤어요</h1>
      <p className="muted">{cur.title} · 조항 {cur.result.clauses.length}개</p>
      <div className="card" style={{ marginTop: 16 }}>
        <p>높음 {c["높음"]} · 중간 {c["중간"]} · 참고 {c["참고"]}</p>
        <p className="muted" style={{ marginTop: 6 }}>자세한 결과 요약 화면은 5단계에서 만들어요.</p>
        <span className="stage-tag">5단계에서 만들어요</span>
      </div>
      <Link href="/review" className="btn-primary" style={{ marginTop: 12 }}>입력 화면으로 돌아가기</Link>
    </>
  );
}
