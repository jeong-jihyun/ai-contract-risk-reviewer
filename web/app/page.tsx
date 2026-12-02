"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowIcon, HighIcon, MediumIcon, InfoIcon, ReviewIcon } from "@/components/Icons";
import HistoryCard from "@/components/HistoryCard";
import { listHistory, type HistoryItem } from "@/lib/history";
import { openFromHistory } from "@/lib/store";

export default function Home() {
  const router = useRouter();
  const [recent, setRecent] = useState<HistoryItem[]>([]);
  useEffect(() => setRecent(listHistory()), []);
  // 검토 현황 = 가장 최근 검토 기준
  const last = recent[0]?.result.counts;
  const counts = { high: last?.["높음"] ?? 0, medium: last?.["중간"] ?? 0, info: last?.["참고"] ?? 0 };

  return (
    <>
      <div className="eyebrow">Contract clarity, made simple</div>
      <h1>계약서, 서명하기 전에<br />한 번 더 살펴보세요.</h1>
      <p className="muted">놓치기 쉬운 주의 문구를 쉬운 말과 확인 질문으로 정리해 드려요.</p>

      <section className="hero" aria-labelledby="hero-title">
        <div className="eyebrow">Smart review</div>
        <h2 id="hero-title">복잡한 조항도<br />한눈에 명확하게</h2>
        <p>계약서 내용을 입력하고 주의가 필요한 항목을 확인해 보세요.</p>
        <Link href="/review" className="btn-primary">
          새 계약서 검토하기 <ArrowIcon />
        </Link>
      </section>

      <div className="wide-split home-split">
      <div className="col-main">
      <div className="section-head">
        <h2>검토 현황</h2>
        <span className="muted">{recent[0] ? "가장 최근 검토 기준" : "최근 활동"}</span>
      </div>
      <div className="stats">
        <div className="stat">
          <span className="lv lv-high"><HighIcon /> 높음</span>
          <b className="lv-high">{counts.high}</b>
          <span className="sub">주의 필요</span>
        </div>
        <div className="stat">
          <span className="lv lv-medium"><MediumIcon /> 중간</span>
          <b className="lv-medium">{counts.medium}</b>
          <span className="sub">확인 권장</span>
        </div>
        <div className="stat">
          <span className="lv lv-info"><InfoIcon /> 참고</span>
          <b className="lv-info">{counts.info}</b>
          <span className="sub">참고 사항</span>
        </div>
      </div>

      </div>
      <div className="col-side">
      <div className="section-head">
        <h2>최근 검토</h2>
        <Link href="/history" className="btn-small">전체 보기</Link>
      </div>
      {recent.length ? (
        recent.slice(0, 3).map((h) => (
          <HistoryCard key={h.id} h={h} onOpen={() => { openFromHistory(h); router.push("/review/result"); }} />
        ))
      ) : (
        <div className="card empty-card">
          <span className="doc-icon"><ReviewIcon size={24} /></span>
          <div>
            <p style={{ fontWeight: 600 }}>아직 검토한 계약서가 없어요.</p>
            <p className="muted">검토하면 최근 결과와 주의 항목이 여기에 보여요.</p>
          </div>
        </div>
      )}

      </div>
      </div>

      <div className="disclaimer" role="note">
        <strong>이 서비스는 법률 자문이 아닙니다.</strong>
        자동 탐지 결과만으로 계약의 안전성이나 법적 효력을 판단할 수 없어요. 중요한 계약은 서명 전에 변호사 등 전문가에게 확인하세요.
      </div>
    </>
  );
}
