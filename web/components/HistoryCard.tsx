import type { HistoryItem } from "@/lib/history";
import { HighIcon, MediumIcon, InfoIcon, ReviewIcon } from "./Icons";
import "@/app/history/history.css";

export function fmtDate(t: number) {
  const d = new Date(t);
  return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export default function HistoryCard({ h, onOpen, onDelete }: { h: HistoryItem; onOpen: () => void; onDelete?: () => void }) {
  const c = h.result.counts;
  const total = h.result.findings.length;
  const done = h.checked?.length || 0;
  return (
    <div className="h-card">
      <button className="h-main" onClick={onOpen} aria-label={`${h.title} 결과 열기`}>
        <span className="doc-icon"><ReviewIcon size={22} /></span>
        <span className="h-body">
          <span className="h-title">{h.title}</span>
          <span className="h-meta">{fmtDate(h.createdAt)} · 조항 {h.result.clauses.length}개</span>
          <span className="h-chips">
            <span className="lv lv-high"><HighIcon size={12} /> {c["높음"]}</span>
            <span className="lv lv-medium"><MediumIcon size={12} /> {c["중간"]}</span>
            <span className="lv lv-info"><InfoIcon size={12} /> {c["참고"]}</span>
            {total > 0 && <span className={`h-done${done === total ? " all" : ""}`}>확인 {done}/{total}</span>}
          </span>
        </span>
      </button>
      {onDelete && <button className="h-del" onClick={onDelete} aria-label={`${h.title} 삭제`}>삭제</button>}
    </div>
  );
}

