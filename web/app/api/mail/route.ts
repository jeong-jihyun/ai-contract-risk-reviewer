/**
 * 메일 바로 보내기 (Brevo 무료, 하루 300통). 내용은 저장·기록하지 않는다.
 * 환경변수: BREVO_API_KEY, MAIL_FROM(Brevo에서 인증한 내 메일), MAIL_FROM_NAME(선택), MAIL_DAILY_LIMIT(기본 20)
 * 하루 제한은 서버 인스턴스 메모리 기준이라 대략적이다(Brevo 자체 한도 300통이 최종 상한).
 */
export const runtime = "nodejs";

const LIMIT = Number(process.env.MAIL_DAILY_LIMIT || 20);
const g = globalThis as unknown as { __mail?: { day: string; n: number } };

function json(status: number, body: object) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
const today = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10); // 한국 날짜
const EMAIL = /^[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]+$/;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function GET(req: Request) {
  const ready = !!(process.env.BREVO_API_KEY && process.env.MAIL_FROM);
  // ?test=1 : 보내는 사람 본인(MAIL_FROM)에게만 시험 메일 1통 (다른 주소로는 못 보냄)
  if (ready && new URL(req.url).searchParams.get("test") === "1") {
    return POST(new Request(req.url, { method: "POST", body: JSON.stringify({
      to: process.env.MAIL_FROM, subject: "[ClearClause] 메일 보내기 시험",
      body: "ClearClause 앱의 메일 보내기 기능 시험 메일입니다.\n이 메일이 받은편지함에 왔는지, 정크 메일함에 왔는지 확인해 주세요.",
    }) }));
  }
  const c = g.__mail?.day === today() ? g.__mail.n : 0;
  return json(200, { ready, remaining: Math.max(0, LIMIT - c), limit: LIMIT });
}

export async function POST(req: Request) {
  const key = process.env.BREVO_API_KEY, from = process.env.MAIL_FROM;
  if (!key || !from) return json(503, { code: "NO_KEY", message: "메일 보내기가 아직 설정되지 않았어요." });
  let b: { to?: string; subject?: string; body?: string; replyTo?: string };
  try { b = await req.json(); } catch { return json(400, { code: "BAD_INPUT", message: "요청을 읽지 못했어요." }); }
  const to = (b.to || "").trim(), subject = (b.subject || "").trim(), text = (b.body || "").trim(), replyTo = (b.replyTo || "").trim();
  if (!EMAIL.test(to)) return json(400, { code: "BAD_TO", message: "받는 사람 메일 주소를 확인해 주세요." });
  if (replyTo && !EMAIL.test(replyTo)) return json(400, { code: "BAD_REPLY", message: "답장 받을 메일 주소를 확인해 주세요." });
  if (!subject || subject.length > 150) return json(400, { code: "BAD_SUBJECT", message: "제목은 1~150자로 써 주세요." });
  if (!text || text.length > 5000) return json(400, { code: "BAD_BODY", message: "본문은 1~5,000자로 써 주세요." });

  const day = today();
  if (g.__mail?.day !== day) g.__mail = { day, n: 0 };
  if (g.__mail.n >= LIMIT) return json(429, { code: "LIMIT", message: `오늘 보낼 수 있는 ${LIMIT}통을 다 썼어요. 내일 다시 보내 주세요.` });

  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json", "api-key": key },
    body: JSON.stringify({
      sender: { email: from, name: process.env.MAIL_FROM_NAME || "ClearClause" },
      to: [{ email: to }],
      ...(replyTo ? { replyTo: { email: replyTo } } : {}),
      subject,
      textContent: text,
      htmlContent: `<div style="white-space:pre-wrap;font-family:sans-serif;font-size:15px;line-height:1.6">${esc(text)}</div>`,
    }),
  }).catch(() => null);
  if (!r) return json(502, { code: "UPSTREAM", message: "메일 서버에 연결하지 못했어요." });
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    const msg = r.status === 401 ? "메일 서비스 키를 확인해 주세요." : r.status === 400 && String(e?.message || "").includes("sender") ? "보내는 사람 메일이 Brevo에서 인증되지 않았어요." : `메일을 보내지 못했어요. (${r.status})`;
    return json(502, { code: "SEND_FAIL", message: msg });
  }
  g.__mail.n++;
  return json(200, { ok: true, remaining: Math.max(0, LIMIT - g.__mail.n) });
}
