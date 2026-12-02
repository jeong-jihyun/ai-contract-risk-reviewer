"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { loadCurrent, markShown, type CurrentReview } from "@/lib/store";
import { RULES, EXPECTED, type Finding, type Level } from "@/lib/engine";
import { HighIcon, MediumIcon, InfoIcon } from "@/components/Icons";
import "./result.css";

const LV: Record<Level, { cls: string; Icon: typeof HighIcon; sub: string }> = {
  높음: { cls: "high", Icon: HighIcon, sub: "주의 필요" },
  중간: { cls: "medium", Icon: MediumIcon, sub: "확인 권장" },
  참고: { cls: "info", Icon: InfoIcon, sub: "참고 사항" },
};
const LEVELS: Level[] = ["높음", "중간", "참고"];

/* ---------- 분석 진행 (실제 결과 숫자를 단계별로 보여 줌, 약 1초) ---------- */
function Progress({ cur, onDone }: { cur: CurrentReview; onDone: () => void }) {
  const steps = [
    `조항 ${cur.result.clauses.length}개로 나눴어요`,
    `주의 규칙 ${RULES.length}개로 확인했어요`,
    `빠지기 쉬운 내용 ${Object.keys(EXPECTED).length}가지를 확인했어요`,
  ];
  const [n, setN] = useState(0);
  useEffect(() => {
    const fast = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const gap = fast ? 120 : 340;
    const ids = steps.map((_, i) => setTimeout(() => setN(i + 1), gap * (i + 1)));
    const end = setTimeout(onDone, gap * (steps.length + 1));
    return () => { ids.forEach(clearTimeout); clearTimeout(end); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="analyzing" role="status" aria-live="polite">
      <div className="eyebrow">Analyzing</div>
      <h1>계약서를 살펴보는 중</h1>
      <p className="muted">{cur.title}</p>
      <ol className="steps">
        {steps.map((s, i) => (
          <li key={i} className={i < n ? "done" : i === n ? "now" : ""}>
            <span className="dot" aria-hidden>{i < n ? "✓" : i + 1}</span>
            {i < n ? s : ["조항 나누는 중", "주의 규칙 확인 중", "빠진 내용 확인 중"][i]}
          </li>
        ))}
      </ol>
      <p className="hint">계약서 내용은 이 폰 안에서만 검사해요.</p>
    </div>
  );
}

/* ---------- 결과 카드 ---------- */
function FindingCard({ f, idx, done }: { f: Finding; idx: number; done: boolean }) {
  const { cls, Icon } = LV[f.level];
  return (
    <Link href={`/review/finding?i=${idx}`} className="finding-link" aria-label={`${f.clause} ${f.title} 자세히 보기`}>
    <div className="finding">
      <div className="finding-top">
        <span><span className={`chip chip-${cls}`}><Icon /> {f.level}</span>{done && <span className="done-mark">✓ 확인함</span>}</span>
        <span className="clause-no">{f.clause}</span>
      </div>
      <h3>{f.title}</h3>
      {f.snippet && <p className="snippet">“{f.snippet}”</p>}
      <p className="why">{f.why}</p>
    </div>
    </Link>
  );
}

export default function ResultPage() {
  const [cur, setCur] = useState<CurrentReview | null | undefined>(undefined);
  const [showProg, setShowProg] = useState(false);
  const [filter, setFilter] = useState<Level | "전체">("전체");
  const [view, setView] = useState<"level" | "clause">("level");
  const [toast, setToast] = useState("");

  useEffect(() => {
    const c = loadCurrent();
    setCur(c);
    if (c && !c.shown) setShowProg(true);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 2200);
    return () => clearTimeout(id);
  }, [toast]);

  const findings = useMemo(
    () => (cur ? cur.result.findings.filter((f) => filter === "전체" || f.level === filter) : []),
    [cur, filter]
  );
  const questions = useMemo(() => {
    if (!cur) return [];
    const seen = new Set<string>();
    return cur.result.findings.filter((f) => {
      const k = f.ask + f.clause;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [cur]);

  if (cur === undefined) return null;
  if (!cur)
    return (
      <div className="card placeholder">
        <p className="muted">검토한 내용이 없어요. 탭을 닫으면 방금 결과가 사라져요.</p>
        <Link href="/review" className="btn-small" style={{ marginTop: 12 }}>검토하러 가기</Link>
      </div>
    );
  if (showProg) return <Progress cur={cur} onDone={() => { markShown(); setShowProg(false); }} />;

  const c = cur;
  const r = c.result;
  const total = r.findings.length;
  const when = new Date(c.createdAt);
  const missingQ = `계약서에 ${r.missing.join(", ")} 내용이 보이지 않는데, 어디에 정해져 있나요?`;

  async function copyQuestions() {
    const lines = [`[${c.title}] 확인하고 싶은 내용`, ...questions.map((f, i) => `${i + 1}. (${f.clause} ${f.title}) ${f.ask}`)];
    if (r.missing.length) lines.push(`${questions.length + 1}. ${missingQ}`);
    const text = lines.join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setToast("질문을 복사했어요. 카톡·메일에 붙여넣으세요.");
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      setToast(ok ? "질문을 복사했어요." : "복사하지 못했어요. 길게 눌러 직접 복사해 주세요.");
    }
  }

  return (
    <>
      <div className="eyebrow">Review report</div>
      <h1>검토 결과</h1>
      <p className="muted">
        {c.title} · 조항 {r.clauses.length}개 · {when.getMonth() + 1}/{when.getDate()} {String(when.getHours()).padStart(2, "0")}:{String(when.getMinutes()).padStart(2, "0")}
      </p>

      <div className="stats" style={{ marginTop: 16 }}>
        {LEVELS.map((lv) => {
          const { cls, Icon, sub } = LV[lv];
          const on = filter === lv;
          return (
            <button key={lv} className={`stat stat-btn${on ? " on" : ""}`} aria-pressed={on} onClick={() => setFilter(on ? "전체" : lv)}>
              <span className={`lv lv-${cls}`}><Icon /> {lv}</span>
              <b className={`lv-${cls}`}>{r.counts[lv]}</b>
              <span className="sub">{sub}</span>
            </button>
          );
        })}
      </div>

      <div className={`notice${total ? "" : " neutral"}`}>
        {total
          ? `주의가 필요한 문구를 ${total}곳에서 찾았어요. 상대방에게 확인해 보세요.`
          : "현재 규칙에서 발견된 항목이 없어요. 안전하다는 뜻은 아니며, 규칙에 없는 위험이 있을 수 있어요."}
      </div>

      <div className="wide-split">
      <div className="col-main">
      {total > 0 && (
        <>
          <div className="section-head">
            <h2>발견된 주의 문구</h2>
            <div className="seg mini" role="tablist" aria-label="보기 방식">
              <button role="tab" aria-selected={view === "level"} onClick={() => setView("level")}>수준별</button>
              <button role="tab" aria-selected={view === "clause"} onClick={() => setView("clause")}>조항별</button>
            </div>
          </div>
          <div className="filter-tabs" role="tablist" aria-label="수준 거르기">
            {(["전체", ...LEVELS] as const).map((t) => (
              <button key={t} role="tab" aria-selected={filter === t} onClick={() => setFilter(t)}>
                {t} {t === "전체" ? total : r.counts[t]}
              </button>
            ))}
          </div>

          {view === "level"
            ? findings.length
              ? findings.map((f, i) => <FindingCard key={i} f={f} idx={r.findings.indexOf(f)} done={!!c.checked?.includes(r.findings.indexOf(f))} />)
              : <p className="empty">이 수준에서 찾은 문구가 없어요.</p>
            : r.clauses.map((cl, ci) => {
                const fs = findings.filter((f) => f.clause === cl.no);
                if (filter !== "전체" && !fs.length) return null;
                return (
                  <div className="clause-group" key={ci}>
                    <p className="clause-head">{cl.title || cl.no}</p>
                    {fs.length ? fs.map((f, i) => <FindingCard key={i} f={f} idx={r.findings.indexOf(f)} done={!!c.checked?.includes(r.findings.indexOf(f))} />) : <p className="none">규칙에 걸린 문구가 없어요.</p>}
                  </div>
                );
              })}
        </>
      )}

      {total === 0 && <p className="empty wide-only">주의 문구가 없어요.</p>}
      </div>
      <aside className="col-side">
      {r.missing.length > 0 && (
        <>
          <div className="section-head"><h2>빠진 것처럼 보이는 내용</h2></div>
          <div className="card">
            <div className="missing">{r.missing.map((m) => <span key={m} className="chip chip-medium">{m}</span>)}</div>
            <p className="muted" style={{ marginTop: 8 }}>계약서에서 이 내용을 찾지 못했어요. 별첨이나 다른 문서에 있는지 확인해 보세요.</p>
          </div>
        </>
      )}

      {(questions.length > 0 || r.missing.length > 0) && (
        <>
          <div className="section-head">
            <h2>상대방에게 물어볼 질문</h2>
            <button className="btn-small" onClick={copyQuestions}>모두 복사</button>
          </div>
          <ol className="questions">
            {questions.map((f, i) => (
              <li key={i}><span className="q-from">{f.clause} {f.title}</span>{f.ask}</li>
            ))}
            {r.missing.length > 0 && <li><span className="q-from">빠진 내용</span>{missingQ}</li>}
          </ol>
        </>
      )}

      </aside>
      </div>

      <div className="disclaimer" role="note">
        <strong>법률 자문 아님 · 전문가 확인 필요</strong>
        이 결과는 규칙으로 문구를 찾은 검토 보조 정보예요. 규칙에 걸리지 않은 위험이 있을 수 있고, 법령·판례·계약 전체 맥락은 판단하지 않아요. 서명 전에 변호사 등 전문가에게 확인하세요.
      </div>

      <Link href="/review/report" className="btn-primary">보고서 만들기 (PDF·메일·공유)</Link>
      {!c.title.startsWith("[표준]") && <Link href="/forms?with=current" className="btn-primary btn-secondary" style={{ marginTop: 10 }}>표준계약서와 비교</Link>}
      <Link href="/review" className="btn-primary btn-secondary" style={{ marginTop: 10 }}>글 고치고 다시 검토하기</Link>

      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
