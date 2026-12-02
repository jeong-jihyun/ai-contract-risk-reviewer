/**
 * 조항 하나에 대한 AI 해설 (Gemini). 사용자가 동의했을 때만 호출된다.
 * - 보내는 것: 조항 제목·문장 1개, 규칙 이름, 사용자의 입장(갑/을/모름)
 * - 저장·기록(log)하지 않는다. 키는 Vercel 환경변수 GEMINI_API_KEY.
 */
export const runtime = "nodejs";
export const maxDuration = 60;

const MODELS = (process.env.GEMINI_MODEL || "gemini-3.6-flash,gemini-3.5-flash-lite,gemini-2.5-flash")
  .split(",").map((s) => s.trim()).filter(Boolean);

function json(status: number, body: object) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}

const SCHEMA = {
  type: "OBJECT",
  properties: {
    plain: { type: "STRING", description: "조항을 쉬운 말로 풀이 (3~5문장, 예시 1개 포함)" },
    risks: { type: "ARRAY", items: { type: "STRING" }, description: "사용자 입장에서 생길 수 있는 일 2~3개 (가능성으로만 표현)" },
    rewrites: { type: "ARRAY", items: { type: "STRING" }, description: "이 계약서 문장을 바탕으로 고쳐 쓴 문구 1~2개" },
    subject: { type: "STRING", description: "상대방에게 보낼 메일 제목" },
    message: { type: "STRING", description: "상대방에게 정중히 수정·확인을 요청하는 메시지 본문 (6~10줄)" },
  },
  required: ["plain", "risks", "rewrites", "subject", "message"],
};

function prompt(b: Body) {
  const side = b.side === "갑" ? "갑(계약서에서 '갑'으로 표시된 쪽)" : b.side === "을" ? "을(계약서에서 '을'로 표시된 쪽)" : "어느 쪽인지 모름(양쪽 입장을 모두 고려)";
  return `당신은 계약서를 처음 보는 일반인을 돕는 '검토 보조' 도우미입니다. 법률 자문을 하지 않습니다.
규칙:
- 쉬운 한국어로, 짧은 문장으로 씁니다. 법률 용어는 풀어 씁니다.
- "안전합니다", "문제없습니다", "불법입니다", "무효입니다" 같은 단정은 하지 않습니다. "~일 수 있어요", "~를 확인해 보세요"처럼 씁니다.
- 법령·판례 이름이나 조문 번호를 지어내지 않습니다.
- 고쳐 쓸 문구는 아래 계약서 문장의 단어를 살려 쓰고, 숫자를 정할 수 없으면 ○로 비워 둡니다.
- 메시지는 상대방과 관계를 해치지 않게 정중하게, 문장마다 줄을 바꿔(\\n) 읽기 쉽게 쓰고, 마지막 줄 서명 자리는 "○○ 드림"으로 둡니다.
- 사용자 입장: ${side}

계약서 이름: ${b.contractTitle || "(없음)"}
걸린 규칙: ${b.ruleTitle} — ${b.why}
조항 제목: ${b.clauseTitle}
조항 문장:
"""
${b.clauseText}
"""`;
}

interface Body { clauseText: string; clauseTitle: string; ruleTitle: string; why: string; side: "갑" | "을" | "모름"; contractTitle?: string }

export async function POST(req: Request) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return json(503, { code: "NO_KEY", message: "AI 해설이 아직 설정되지 않았어요." });
  let b: Body;
  try {
    b = await req.json();
  } catch {
    return json(400, { code: "BAD_INPUT", message: "요청을 읽지 못했어요." });
  }
  if (!b?.clauseText || typeof b.clauseText !== "string") return json(400, { code: "BAD_INPUT", message: "조항 문장이 없어요." });
  if (b.clauseText.length > 4000) return json(413, { code: "TOO_LONG", message: "조항이 너무 길어요(4,000자 이하)." });

  const body = JSON.stringify({
    contents: [{ role: "user", parts: [{ text: prompt(b) }] }],
    generationConfig: { temperature: 0.3, responseMimeType: "application/json", responseSchema: SCHEMA },
  });
  let lastStatus = 0;
  for (const model of MODELS) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body,
    }).catch(() => null);
    if (!r) return json(502, { code: "UPSTREAM", message: "AI 서버에 연결하지 못했어요." });
    if (r.status === 404 || r.status >= 500) { lastStatus = r.status; continue; } // 없는 모델·일시 과부하(503)면 다음 모델
    if (r.status === 429) return json(429, { code: "QUOTA", message: "오늘 무료 사용량을 다 썼어요. 내일 다시 시도해 주세요." });
    if (!r.ok) return json(502, { code: "UPSTREAM", message: `AI가 답하지 못했어요. (${r.status})` });
    const out = await r.json();
    const text: string = (out?.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || "").join("");
    try {
      const a = JSON.parse(text);
      return json(200, {
        plain: String(a.plain || ""),
        risks: (a.risks || []).map(String).slice(0, 4),
        rewrites: (a.rewrites || []).map(String).slice(0, 3),
        subject: String(a.subject || ""),
        message: String(a.message || ""),
        model,
      });
    } catch {
      return json(502, { code: "BAD_OUTPUT", message: "AI 답을 읽지 못했어요. 다시 시도해 주세요." });
    }
  }
  if (lastStatus >= 500) return json(503, { code: "BUSY", message: "AI 서버가 잠시 바빠요. 잠시 후 다시 시도해 주세요." });
  return json(502, { code: "NO_MODEL", message: "사용할 수 있는 AI 모델을 찾지 못했어요." });
}

/** ?check=1 : 샘플 조항(가짜)으로 실제 해설이 만들어지는지 확인 (배포 점검용, 무료 사용량 1회) */
export async function GET(req: Request) {
  if (new URL(req.url).searchParams.get("check") !== "1") return json(200, { ready: !!process.env.GEMINI_API_KEY });
  const sample = new Request(req.url, {
    method: "POST",
    body: JSON.stringify({ clauseText: "제4조 (해지)\n갑은 필요하다고 인정하는 경우 사전 통지 없이 언제든지 계약을 해지할 수 있다.", clauseTitle: "제4조 (해지)", ruleTitle: "일방적 해지·변경", why: "한쪽이 마음대로 계약을 끝낼 수 있어 보여요.", side: "을", contractTitle: "샘플(가짜) 용역 계약서" }),
  });
  return POST(sample);
}
