"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { compare, clauseName, type Comparison } from "@/lib/compare";
import { loadCompare, loadCurrent, type CompareSet } from "@/lib/store";
import type { Clause, Finding } from "@/lib/engine";
import "./compare.css";

type Tab = "pairs" | "onlyStd" | "onlyMine";

function FlagChip({ fs }: { fs: Finding[] }) {
  if (!fs.length) return null;
  const high = fs.some((f) => f.level === "높음");
  return <span className={`chip ${high ? "chip-high" : "chip-medium"}`}>주의 문구 {fs.length}</span>;
}

function Texts({ mine, std }: { mine?: Clause; std?: Clause }) {
  return (
    <div className={`cmp-texts${mine && std ? " pair" : ""}`}>
      {mine && <div className="cmp-text mine"><span className="label">내 계약서 · {mine.no}</span>{mine.text}</div>}
      {std && <div className="cmp-text std"><span className="label">표준계약서 · {std.no}</span>{std.text}</div>}
    </div>
  );
}

function Toggle({ open, set, label }: { open: boolean; set: (v: boolean) => void; label: string }) {
  return <button className="cmp-toggle" aria-expanded={open} onClick={() => set(!open)}>{open ? "접기" : label}</button>;
}

function PairCard({ p }: { p: Comparison["pairs"][number] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="cmp-card">
      <div className="chips-row">
        {p.topics.map((t) => <span key={t} className="chip chip-info">{t}</span>)}
        <FlagChip fs={p.findings} />
      </div>
      <div className="cmp-row"><span className="tag">내 계약서</span><span className="name">{p.mine.no} {clauseName(p.mine)}</span></div>
      <div className="cmp-row"><span className="tag std">표준</span><span className="name">{p.std.no} {clauseName(p.std)}</span></div>
      {p.findings.length > 0 && <p className="cmp-hint">내 조항에 주의 문구가 있어요. 표준계약서 문구와 나란히 보며 어떻게 다른지 확인해 보세요.</p>}
      <Toggle open={open} set={setOpen} label="나란히 보기" />
      {open && <Texts mine={p.mine} std={p.std} />}
    </div>
  );
}

function StdCard({ s }: { s: Comparison["onlyStd"][number] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="cmp-card">
      <div className="chips-row">{s.topics.map((t) => <span key={t} className="chip chip-info">{t}</span>)}</div>
      <div className="cmp-row"><span className="tag std">표준</span><span className="name">{s.std.no} {clauseName(s.std)}</span></div>
      <p className="cmp-hint">내 계약서에서 비슷한 조항을 찾지 못했어요. 다른 조항 안에 들어 있는지, 넣을 필요가 있는지 확인해 보세요.</p>
      <Toggle open={open} set={setOpen} label="표준 문구 보기" />
      {open && <Texts std={s.std} />}
    </div>
  );
}

function MineCard({ m }: { m: Comparison["onlyMine"][number] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="cmp-card">
      <div className="chips-row">
        {m.topics.map((t) => <span key={t} className="chip chip-info">{t}</span>)}
        <FlagChip fs={m.findings} />
      </div>
      <div className="cmp-row"><span className="tag">내 계약서</span><span className="name">{m.mine.no} {clauseName(m.mine)}</span></div>
      <p className="cmp-hint">표준계약서에는 비슷한 조항이 없어요. 나에게 불리한 내용이 더해진 건 아닌지 읽어 보세요.</p>
      <Toggle open={open} set={setOpen} label="내 문구 보기" />
      {open && <Texts mine={m.mine} />}
    </div>
  );
}

export default function ComparePage() {
  const [set, setSet] = useState<CompareSet | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>("pairs");
  const [toast, setToast] = useState("");
  const [fromCurrent, setFromCurrent] = useState(false);

  useEffect(() => {
    const c = loadCompare();
    setSet(c);
    setFromCurrent(!!c && loadCurrent()?.text === c.mineText);
  }, []);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(""), 2600); return () => clearTimeout(t); } }, [toast]);

  const cmp = useMemo(() => (set ? compare(set.mineText, set.stdText) : null), [set]);

  if (set === undefined) return null;
  if (!set || !cmp) {
    return (
      <>
        <div className="eyebrow">Compare</div>
        <h1>표준계약서와 비교</h1>
        <p className="empty">비교할 계약서가 없어요. 검토 결과 화면이나 양식 탭에서 비교를 시작해 주세요.</p>
        <Link href="/forms" className="btn-primary">양식 탭으로</Link>
      </>
    );
  }

  const noClauses = cmp.mineCount === 0 || cmp.stdCount === 0;
  const tiles: { key: Tab; label: string; n: number; sub: string; cls: string }[] = [
    { key: "pairs", label: "짝 맞은 조항", n: cmp.pairs.length, sub: "나란히 비교", cls: "lv-ok" },
    { key: "onlyStd", label: "표준에만", n: cmp.onlyStd.length, sub: "빠졌는지 확인", cls: "lv-medium" },
    { key: "onlyMine", label: "내 것에만", n: cmp.onlyMine.length, sub: "더해진 내용", cls: "lv-info" },
  ];

  async function copyQuestions() {
    const text = cmp!.onlyStd.map((s, i) => `${i + 1}. 표준계약서에는 '${clauseName(s.std)}' 조항이 있는데, 이 계약서에도 같은 내용을 넣을 수 있을까요?`).join("\n");
    try { await navigator.clipboard.writeText(text); setToast("질문을 복사했어요."); } catch { setToast("복사하지 못했어요. 길게 눌러 직접 복사해 주세요."); }
  }

  return (
    <>
      <div className="eyebrow">Compare</div>
      <h1>표준계약서와 비교</h1>
      <p className="cmp-who">내 계약서 <b>{set.mineTitle}</b> (조항 {cmp.mineCount}개)<br />표준 <b>{set.stdTitle}</b> (조항 {cmp.stdCount}개)</p>

      {noClauses ? (
        <div className="notice warn" style={{ display: "block" }}>
          {cmp.mineCount === 0 ? "내 계약서" : "표준계약서"}에서 '제○조' 조항을 찾지 못해 비교할 수 없어요. 조항 번호가 있는 계약서로 다시 시도해 주세요.
        </div>
      ) : (
        <>
          <div className="stats" style={{ marginTop: 16 }}>
            {tiles.map((t) => (
              <button key={t.key} className={`stat stat-btn${tab === t.key ? " on" : ""}`} aria-pressed={tab === t.key} onClick={() => setTab(t.key)}>
                <span className={`lv ${t.cls}`}>{t.label}</span>
                <b className={t.cls}>{t.n}</b>
                <span className="sub">{t.sub}</span>
              </button>
            ))}
          </div>

          <div className="notice">
            {cmp.onlyStd.length
              ? `표준계약서의 조항 ${cmp.onlyStd.length}개를 내 계약서에서 찾지 못했어요. 빠진 내용인지 확인해 보세요.`
              : "표준계약서의 조항마다 비슷한 조항을 내 계약서에서 찾았어요. 내용이 같다는 뜻은 아니니 나란히 읽어 보세요."}
          </div>

          <div className="filter-tabs" role="tablist" aria-label="비교 보기">
            {tiles.map((t) => (
              <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}>{t.label} {t.n}</button>
            ))}
          </div>

          {tab === "pairs" && (cmp.pairs.length ? <div className="grid-2">{cmp.pairs.map((p, i) => <PairCard key={i} p={p} />)}</div> : <p className="empty">짝이 맞는 조항을 찾지 못했어요. 종류가 다른 계약서일 수 있어요.</p>)}
          {tab === "onlyStd" && (
            cmp.onlyStd.length ? (
              <>
                <div className="grid-2">{cmp.onlyStd.map((s, i) => <StdCard key={i} s={s} />)}</div>
                <button className="btn-primary btn-secondary" onClick={copyQuestions}>상대방에게 물어볼 질문 복사</button>
              </>
            ) : <p className="empty">표준계약서에만 있는 조항이 없어요.</p>
          )}
          {tab === "onlyMine" && (cmp.onlyMine.length ? <div className="grid-2">{cmp.onlyMine.map((m, i) => <MineCard key={i} m={m} />)}</div> : <p className="empty">내 계약서에만 있는 조항이 없어요.</p>)}
        </>
      )}

      <div className="disclaimer" role="note">
        <strong>조항 짝 맞추기는 제목·낱말 기준이에요</strong>
        폰 안에서 조항 제목과 낱말로 비슷한 조항끼리 묶었어요. 이름이 다르면 짝을 못 찾을 수 있고, 짝이 맞아도 내용까지 같다는 뜻은 아니에요. 법률 자문이 아니니 중요한 계약은 전문가에게 확인하세요.
      </div>

      <Link href={fromCurrent ? "/forms?with=current" : "/forms"} className="btn-primary btn-secondary">다른 표준계약서 고르기</Link>
      {fromCurrent && <Link href="/review/result" className="btn-primary btn-secondary" style={{ marginTop: 10 }}>검토 결과로</Link>}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
