"use client";
import { useEffect, useState } from "react";
import { loadSettings, saveSettings } from "@/lib/history";
import "./AiPanel.css";

/** 메일 바로 보내기 폼 (AI 메시지·보고서 공용). 서버는 /api/mail (Brevo 무료). */
export default function MailForm({ subject, body, onToast }: { subject: string; body: string; onToast: (s: string) => void }) {
  const [mail, setMail] = useState<{ ready: boolean; remaining: number } | null>(null);
  const [to, setTo] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    setReplyTo(loadSettings().replyTo || "");
    fetch("/api/mail").then((r) => r.json()).then(setMail).catch(() => setMail({ ready: false, remaining: 0 }));
  }, []);

  async function copy(t: string, m: string) {
    try { await navigator.clipboard.writeText(t); onToast(m); } catch { onToast("복사하지 못했어요. 길게 눌러 직접 복사해 주세요."); }
  }

  async function send() {
    if (sending) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim())) return onToast("받는 사람 메일 주소를 확인해 주세요.");
    if (!confirm(`${to.trim()} 에게 이 메일을 보낼까요?\n제목: ${subject}`)) return;
    setSending(true);
    try {
      saveSettings({ ...loadSettings(), replyTo: replyTo.trim() });
      const r = await fetch("/api/mail", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ to: to.trim(), subject, body, replyTo: replyTo.trim() }) });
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

  if (mail && !mail.ready) return <div className="mail-box"><p className="hint">메일 보내기가 아직 설정되지 않았어요. [복사]나 [공유]를 써 주세요.</p></div>;
  return (
    <div className="mail-box">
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
    </div>
  );
}
