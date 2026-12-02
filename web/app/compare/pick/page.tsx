"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { listHistory, type HistoryItem } from "@/lib/history";
import { loadPendingStd, saveCompare } from "@/lib/store";
import "../compare.css";

/** 양식 카드 [내 계약서와 비교] → 기록에서 내 계약서 고르기 */
export default function PickPage() {
  const router = useRouter();
  const [std, setStd] = useState<{ title: string; text: string } | null | undefined>(undefined);
  const [items, setItems] = useState<HistoryItem[]>([]);

  useEffect(() => {
    setStd(loadPendingStd());
    setItems(listHistory().filter((h) => !h.title.startsWith("[표준]")));
  }, []);

  function pick(h: HistoryItem) {
    if (!std) return;
    saveCompare({ mineTitle: h.title, mineText: h.text, stdTitle: std.title, stdText: std.text });
    router.push("/compare");
  }

  if (std === undefined) return null;
  return (
    <>
      <div className="eyebrow">Compare</div>
      <h1>내 계약서 고르기</h1>
      {std ? <p className="cmp-who">비교할 표준 <b>{std.title}</b></p> : <p className="empty">고른 표준계약서가 없어요. 양식 탭에서 다시 시작해 주세요.</p>}

      {std && (items.length ? (
        <>
          <p className="muted" style={{ margin: "14px 0 10px" }}>검토했던 계약서 중에서 골라 주세요.</p>
          {items.map((h) => {
            const d = new Date(h.createdAt);
            return (
              <button key={h.id} className="pick-item" onClick={() => pick(h)}>
                <h3>{h.title}</h3>
                <span className="hint">{d.getMonth() + 1}/{d.getDate()} · 조항 {h.result.clauses.length}개</span>
              </button>
            );
          })}
        </>
      ) : (
        <>
          <p className="empty">아직 검토한 내 계약서가 없어요. 먼저 내 계약서를 검토하면 여기서 고를 수 있어요.</p>
          <Link href="/review" className="btn-primary">내 계약서 검토하러 가기</Link>
        </>
      ))}
      <Link href="/forms" className="btn-primary btn-secondary" style={{ marginTop: 10 }}>양식 탭으로</Link>
    </>
  );
}
