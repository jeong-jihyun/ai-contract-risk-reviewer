"use client";
import { useEffect, useState } from "react";
import type { Clause, Finding } from "@/lib/engine";
import { patchCurrent, type CurrentReview, type Side, type AiNote } from "@/lib/store";
import "./AiPanel.css";

const REPLY_KEY = "cc.replyTo.v1";

export default function AiPanel({ cur, setCur, f, i, clause, onToast }: {
  cur: CurrentReview; setCur: (c: CurrentReview) => void; f: Finding; i: number; clause: Clause; onToast: (s: string) => void;
}) {
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sec, setSec] = useState(0);
  const [err, setErr] = useState("");
  const note: AiNote | undefined = cur.ai?.[i];
  const [subject, setSubject] = useState(note?.subject || "");
  const [msg, setMsg] = useState(note?.message || "");
  const [mailOpen, setMailOpen] = useState(false);
  const [to, setTo] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [mail, setMail] = useState<{ ready: boolean; remaining: number } | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => { setSubject(note?.subject || ""); setMsg(note?.message || ""); setMailOpen(false); setErr(""); }, [i, note?.at]);
  useEffect(() => { try { setReplyTo(localStorage.getItem(REPLY_KEY) || ""); } catch { /* 무시 */ } }, []);
  useEffect(() => {
    if (!busy) return;
    setSec(0);
    const id = setInterval(() => setSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [busy]);

  function setSide(side: Side) {
    const n = patchCurrent({ side });
    if (n) setCur(n);
  }

  async function ask() {
    if (busy) return;
    if (!cur.aiAgreed) {
      if (!agree) return;
      const n = patchCurrent({ aiAgreed: true });
      if (n) setCur(n);
    }
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/ai", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ clauseText: clause.text, clauseTitle: clause.title, ruleTitle: f.title, why: f.why, side: cur.side || "모름", contractTitle: cur.title }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.message || `AI가 답하지 못했어요. (${r.status})`);
      const n = patchCurrent({ ai: { ...(cur.ai || {}), [i]: { ...j, at: Date.now() } } });
      if (n) setCur(n);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function copy(t: string, m: string) {
    try { await navigator.clipboard.writeText(t); onToast(m); } catch { onToast("복사하지 못했어요. 길게 눌러 직접 복사해 주세요."); }
  }
  async function share() {
    const text = `${subject}\n\n${msg}`;
    if (navigator.share) {
      try { await navigator.share({ title: subject, text }); } catch { /* 취소 */ }
    } else copy(text, "공유를 지원하지 않는 브라우저라 복사했어요.");
  }
  async function openMail() {
    setMailOpen(true);
    setSent(false);
    try { setMail(await (await fetch("/api/mail")).json()); } catch { setMail({ ready: false, remaining: 0 }); }
  }
  async function send() {
    if (sending) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim())) return onToast("받는 사람 메일 주소를 확인해 주세요.");
    if (!confirm(`${to.trim()} 에게 이 메일을 보낼까요?\n제목: ${subject}`)) return;
    setSending(true);
    try {
      try { localStorage.setItem(REPLY_KEY, replyTo.trim()); } catch { /* 무시 */ }
      const r = await fetch("/api/mail", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ to: to.trim(), subject, body: msg, replyTo: replyTo.trim() }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.message || `보내지 못했어요. (${r.status})`);
      setMail((m) => (m ? { ...m, remaining: j.remaining } : m));
      onToast(`보냈어요. 오늘 ${j.remaining}통 더 보낼 수 있어요.`);
      setSent(true);
    } catch (e) {
      onToast((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="ai-panel" aria-labelledby="ai-h">
      <div className="ai-head">
        <h2 id="ai-h">AI 해설</h2>
        <span className="ai-tag">Gemini · 선택</span>
      </div>

      <p className="ai-label">계약서에서 나는 어느 쪽인가요?</p>
      <div className="side-row" role="radiogroup" aria-label="내 입장">
        {(["갑", "을", "모름"] as Side[]).map((s) => (
          <button key={s} role="radio" aria-checked={(cur.side || "") === s} className={(cur.side || "") === s ? "on" : ""} onClick={() => setSide(s)}>
            {s === "모름" ? "잘 모름" : `${s}이에요`}
          </button>
        ))}
      </div>

      {!note && !cur.aiAgreed && (
        <label className="check ai-consent-box">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>이 조항 문장(약 {clause.text.length}자)이 구글 Gemini로 보내지는 데 동의해요. 이 계약서에서는 다시 묻지 않아요. 이 앱은 보낸 내용을 저장하지 않아요.</span>
        </label>
      )}

      {busy ? (
        <div className="ai-loading" role="status" aria-live="polite">
          <div className="bar indeterminate"><span /></div>
          <p className="hint">AI가 조항을 읽고 있어요… {sec}초 (보통 5~15초)</p>
        </div>
      ) : (
        <button className="btn-primary ai-btn" disabled={(!cur.aiAgreed && !agree) || !cur.side} onClick={ask}>
          {note ? "AI 해설 다시 받기" : "AI 해설 보기"}
        </button>
      )}
      {!cur.side && <p className="hint">먼저 내 입장을 골라 주세요. 입장에 맞게 설명해요.</p>}
      {err && <p className="error" role="alert">{err}</p>}

      {note && !busy && (
        <div className="ai-result">
          <h3>쉬운 풀이</h3>
          <p>{note.plain}</p>
          {note.risks.length > 0 && (<><h3>{cur.side && cur.side !== "모름" ? `${cur.side} 입장에서` : "내 입장에서"} 생길 수 있는 일</h3><ul>{note.risks.map((r, k) => <li key={k}>{r}</li>)}</ul></>)}
          {note.rewrites.length > 0 && (
            <>
              <h3>이 계약서에 맞춘 고쳐 쓸 문구</h3>
              {note.rewrites.map((r, k) => (
                <div className="ai-rewrite" key={k}>
                  <p>{r}</p>
                  <button className="btn-small" onClick={() => copy(r, "문구를 복사했어요.")}>복사</button>
                </div>
              ))}
            </>
          )}

          <h3>상대방에게 보낼 메시지 초안</h3>
          <div className="field" style={{ margin: "6px 0" }}>
            <input value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="메일 제목" />
          </div>
          <div className="field" style={{ margin: "6px 0" }}>
            <textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={8} aria-label="메시지 본문" />
          </div>
          <p className="hint">"○○ 드림" 자리에 이름을 넣고, 보내기 전에 내용을 꼭 읽어 보세요.</p>
          <div className="tool-row" style={{ marginTop: 8 }}>
            <button className="btn-small" onClick={() => copy(`${subject}\n\n${msg}`, "메시지를 복사했어요.")}>복사</button>
            <button className="btn-small" onClick={share}>공유(카톡 등)</button>
            <button className="btn-small strong" onClick={openMail}>메일 보내기</button>
          </div>

          {mailOpen && (
            <div className="mail-box">
              {mail && !mail.ready ? (
                <p className="hint">메일 보내기가 아직 설정되지 않았어요. [복사]나 [공유]를 써 주세요.</p>
              ) : (
                <>
                  <div className="field" style={{ margin: "8px 0" }}>
                    <label htmlFor="mail-to">받는 사람</label>
                    <input id="mail-to" type="email" inputMode="email" autoComplete="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="상대방 메일 주소" />
                  </div>
                  <div className="field" style={{ margin: "8px 0" }}>
                    <label htmlFor="mail-reply">답장 받을 내 메일 <span className="opt">(선택, 이 폰에 기억)</span></label>
                    <input id="mail-reply" type="email" inputMode="email" autoComplete="email" value={replyTo} onChange={(e) => setReplyTo(e.target.value)} placeholder="상대방이 답장하면 이 주소로 와요" />
                  </div>
                  <button className="btn-primary" onClick={send} disabled={sending}>{sending ? "보내는 중…" : "보내기"}</button>
                  {mail && <p className="hint">오늘 {mail.remaining}통 더 보낼 수 있어요. 보낸 메일은 앱에 저장되지 않아요.</p>}
                  <p className="notice warn-soft">무료 발송이라 상대방의 <b>스팸(정크) 메일함</b>으로 갈 수 있어요. 보낸 뒤 카톡·문자로 &quot;메일 보냈어요, 스팸함도 확인해 주세요&quot;라고 한마디 남겨 주세요.</p>
                  {sent && (
                    <button className="btn-small" onClick={() => copy("방금 계약서 관련 메일을 보냈어요. 받은편지함에 없으면 스팸(정크) 메일함도 확인 부탁드려요.", "안내 문장을 복사했어요. 카톡에 붙여넣으세요.")}>
                      &quot;스팸함 확인해 주세요&quot; 문장 복사
                    </button>
                  )}
                </>
              )}
            </div>
          )}
          <p className="hint ai-note">AI가 쓴 내용은 틀릴 수 있어요. 법률 자문이 아니에요.</p>
        </div>
      )}
    </section>
  );
}
