"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { listHistory, removeHistory, historySizeKB, type HistoryItem } from "@/lib/history";
import { openFromHistory } from "@/lib/store";
import { ReviewIcon } from "@/components/Icons";
import HistoryCard from "@/components/HistoryCard";
import "./history.css";

type Filter = "전체" | "높음 있음" | "확인 남음";

export default function HistoryPage() {
  const router = useRouter();
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("전체");
  const [toast, setToast] = useState("");

  useEffect(() => setItems(listHistory()), []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 2000);
    return () => clearTimeout(id);
  }, [toast]);

  const shown = useMemo(() => {
    if (!items) return [];
    const k = q.trim().toLowerCase();
    return items.filter((h) => {
      if (k && !(h.title.toLowerCase().includes(k) || h.text.toLowerCase().includes(k))) return false;
      if (filter === "높음 있음") return h.result.counts["높음"] > 0;
      if (filter === "확인 남음") return (h.checked?.length || 0) < h.result.findings.length;
      return true;
    });
  }, [items, q, filter]);

  if (!items) return null;

  function open(h: HistoryItem) {
    openFromHistory(h);
    router.push("/review/result");
  }
  function del(h: HistoryItem) {
    if (!confirm(`'${h.title}' 기록을 지울까요?\n지운 기록은 되돌릴 수 없어요.`)) return;
    removeHistory(h.id);
    setItems(listHistory());
    setToast("기록을 지웠어요.");
  }

  return (
    <>
      <div className="eyebrow">History</div>
      <h1>검토 기록</h1>
      <p className="muted">기록은 이 폰 브라우저에만 저장돼요. 다른 기기와 공유되지 않아요.</p>

      {items.length === 0 ? (
        <div className="card placeholder" style={{ marginTop: 16 }}>
          <span className="doc-icon"><ReviewIcon size={24} /></span>
          <p className="muted">아직 검토한 계약서가 없어요.</p>
          <Link href="/review" className="btn-small" style={{ marginTop: 12 }}>계약서 검토하기</Link>
        </div>
      ) : (
        <>
          <div className="field" style={{ marginBottom: 10 }}>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="문서 이름이나 계약서 내용으로 찾기" aria-label="기록 검색" />
          </div>
          <div className="filter-tabs" role="tablist" aria-label="기록 거르기">
            {(["전체", "높음 있음", "확인 남음"] as Filter[]).map((t) => (
              <button key={t} role="tab" aria-selected={filter === t} onClick={() => setFilter(t)}>{t}</button>
            ))}
          </div>
          <p className="hint" style={{ margin: "0 2px 10px" }}>{shown.length}건 · 저장 공간 약 {historySizeKB()}KB</p>
          {shown.length ? <div className="grid-2">{shown.map((h) => <HistoryCard key={h.id} h={h} onOpen={() => open(h)} onDelete={() => del(h)} />)}</div>
            : <p className="empty">조건에 맞는 기록이 없어요.</p>}
        </>
      )}

      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
