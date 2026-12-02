"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { tokenize, assemble, blankCount, filledCount, shortLabel, type FillState } from "@/lib/fill";
import { loadFill, saveFill, saveCurrent, type FillDoc } from "@/lib/store";
import { review } from "@/lib/engine";
import "./fill.css";

export default function FillPage() {
  const router = useRouter();
  const [doc, setDoc] = useState<FillDoc | null | undefined>(undefined);
  const [st, setSt] = useState<FillState>({ values: {}, checks: {} });
  const [busy, setBusy] = useState("");
  const [toast, setToast] = useState("");
  const docRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const d = loadFill();
    setDoc(d);
    if (d) setSt({ values: d.values || {}, checks: d.checks || {} });
  }, []);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(""), 2600); return () => clearTimeout(t); } }, [toast]);

  const tokens = useMemo(() => (doc ? tokenize(doc.text) : []), [doc]);
  const total = blankCount(tokens);
  const filled = filledCount(tokens, st);

  function update(next: FillState) {
    setSt(next);
    if (doc) saveFill({ title: doc.title, text: doc.text, values: next.values, checks: next.checks });
  }

  function nextBlank() {
    const inputs = [...(docRef.current?.querySelectorAll("input") || [])] as HTMLInputElement[];
    const el = inputs.find((i) => !i.value.trim()) || inputs[0];
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => el.focus({ preventScroll: true }), 300);
  }

  async function exportAs(kind: "docx" | "hwpx") {
    if (!doc || busy) return;
    setBusy(kind);
    try {
      const ex = await import("@/lib/exporters");
      const text = assemble(tokens, st);
      const blob = kind === "docx" ? await ex.toDocx(doc.title, text) : await ex.toHwpx(doc.title, text);
      ex.download(blob, `${ex.safeName(doc.title)}.${kind}`);
      setToast(kind === "docx" ? "워드 파일을 내려받았어요." : "한글 파일을 내려받았어요. 한/글 2014 이상·한컴오피스에서 열려요.");
    } catch (e) {
      setToast((e as Error).message || "파일을 만들지 못했어요.");
    } finally {
      setBusy("");
    }
  }

  async function copy() {
    try { await navigator.clipboard.writeText(assemble(tokens, st)); setToast("완성한 글을 복사했어요."); } catch { setToast("복사하지 못했어요."); }
  }

  function reviewIt() {
    if (!doc) return;
    const text = assemble(tokens, st);
    if (saveCurrent({ title: `[작성] ${doc.title}`.slice(0, 80), text, result: review(text), createdAt: Date.now() })) router.push("/review/result");
    else setToast("폰 저장 공간이 부족해요.");
  }

  function reset() {
    if (!confirm("채운 내용을 모두 지울까요?")) return;
    update({ values: {}, checks: {} });
  }

  if (doc === undefined) return null;
  if (!doc) {
    return (
      <>
        <div className="eyebrow">Fill in</div>
        <h1>빈칸 채워 쓰기</h1>
        <p className="empty">채울 서식이 없어요. 양식 탭에서 표준계약서 카드의 [채워 쓰기]를 눌러 주세요.</p>
        <Link href="/forms" className="btn-primary">양식 탭으로</Link>
      </>
    );
  }

  return (
    <>
      <div className="eyebrow">Fill in</div>
      <h1>빈칸 채워 쓰기</h1>
      <p className="muted">{doc.title}</p>

      <div className="fill-top">
        <div className="prog">
          <p>빈칸 {total}개 중 {filled}개 채움</p>
          <div className="bar" aria-hidden><span style={{ width: `${total ? (filled / total) * 100 : 0}%` }} /></div>
        </div>
        {total > 0 && <button className="btn-small" onClick={nextBlank}>다음 빈칸</button>}
      </div>

      {total === 0 && <div className="notice warn" style={{ display: "block" }}>이 서식에서 빈칸을 찾지 못했어요. 아래 글을 그대로 내려받아 직접 고쳐 주세요.</div>}

      <div className="fill-doc" ref={docRef}>
        {tokens.map((k, i) => {
          if (k.kind === "text") return <span key={i}>{k.s}</span>;
          if (k.kind === "check") {
            const on = !!st.checks[k.id];
            return <button key={i} className="box" role="checkbox" aria-checked={on} aria-label="선택" onClick={() => update({ ...st, checks: { ...st.checks, [k.id]: !on } })}>{on ? "■" : "□"}</button>;
          }
          const v = st.values[k.id] || "";
          const ph = shortLabel(k.label);
          const short = ph !== k.label || ph.length <= 2;
          const w = short ? Math.min(22, Math.max(4.5, v.length + 1.5)) : Math.min(22, Math.max(5, v.length + 2, Math.min(ph.length, 10) + 2, Math.round(k.raw.length / 2)));
          return (
            <input key={i} className={v.trim() ? "done" : ""} value={v} placeholder={ph} aria-label={k.label} style={{ width: `${w}em` }}
              onChange={(e) => update({ ...st, values: { ...st.values, [k.id]: e.target.value } })} enterKeyHint="next"
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); nextBlank(); } }} />
          );
        })}
      </div>
      <p className="hint" style={{ marginTop: 8 }}>밑줄·○○·빈 괄호·띄어쓰기로 빈칸을 찾았어요. 못 찾은 칸은 내려받은 파일에서 직접 고쳐 주세요. 쓴 내용은 이 폰에만 저장돼요.</p>

      <div className="fill-actions">
        <button className="btn-primary" onClick={() => exportAs("docx")} disabled={!!busy} aria-busy={busy === "docx"}>{busy === "docx" ? "만드는 중…" : "워드(.docx) 받기"}</button>
        <button className="btn-primary" onClick={() => exportAs("hwpx")} disabled={!!busy} aria-busy={busy === "hwpx"}>{busy === "hwpx" ? "만드는 중…" : "한글(.hwpx) 받기"}</button>
        <button className="btn-primary btn-secondary" onClick={copy}>글 복사</button>
        <button className="btn-primary btn-secondary" onClick={reviewIt}>이대로 검토하기</button>
      </div>
      <button className="btn-small ghost" style={{ marginTop: 12 }} onClick={reset}>채운 내용 지우기</button>

      <div className="disclaimer" role="note">
        <strong>표준 서식은 출발점이에요</strong>
        법제처가 공개한 서식에 내용을 채운 것이에요. 실제 계약 조건에 맞는지는 상대방과 확인하고, 중요한 계약은 전문가에게 검토받으세요. 표 모양·글꼴은 원본 서식과 다를 수 있어요.
      </div>
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
