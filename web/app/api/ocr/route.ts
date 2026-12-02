/**
 * Gemini로 계약서 사진 한 쪽을 다시 읽는다. 사용자가 화면에서 동의했을 때만 호출된다.
 * - 사진·결과를 저장하거나 기록(log)하지 않는다.
 * - 키는 Vercel 환경변수 GEMINI_API_KEY 에만 둔다.
 */
export const runtime = "nodejs";
export const maxDuration = 60;

const MODELS = (process.env.GEMINI_MODEL || "gemini-3.6-flash,gemini-3.5-flash-lite,gemini-2.5-flash")
  .split(",").map((s) => s.trim()).filter(Boolean);
const MAX_BYTES = 3_000_000;

const PROMPT = `이 사진은 한국어 계약서의 한 쪽입니다. 사진에 보이는 글자를 그대로 옮겨 적으세요.
- 고치거나 요약하거나 설명을 덧붙이지 마세요.
- '제1조 (목적)'처럼 조항 제목은 줄을 바꿔 그대로 적으세요.
- 표는 칸을 ' | '로 나눠 한 줄씩 적으세요.
- 읽을 수 없는 글자는 □로 적으세요.
- 글자만 출력하세요.`;

function json(status: number, body: object) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return json(503, { code: "NO_KEY", message: "AI로 다시 읽기가 아직 설정되지 않았어요." });

  let image: File | null = null;
  try {
    const form = await req.formData();
    const f = form.get("image");
    image = f instanceof File ? f : null;
  } catch {
    return json(400, { code: "BAD_INPUT", message: "사진을 받지 못했어요." });
  }
  if (!image) return json(400, { code: "BAD_INPUT", message: "사진을 받지 못했어요." });
  if (image.size > MAX_BYTES) return json(413, { code: "TOO_LARGE", message: "사진이 너무 커요." });
  if (!/^image\/(jpeg|png|webp)$/.test(image.type)) return json(400, { code: "BAD_TYPE", message: "JPG·PNG 사진만 읽을 수 있어요." });

  const data = Buffer.from(await image.arrayBuffer()).toString("base64");
  const body = JSON.stringify({
    contents: [{ role: "user", parts: [{ text: PROMPT }, { inline_data: { mime_type: image.type, data } }] }],
    generationConfig: { temperature: 0 },
  });

  let lastStatus = 0;
  for (const model of MODELS) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body,
    }).catch(() => null);
    if (!r) return json(502, { code: "UPSTREAM", message: "AI 서버에 연결하지 못했어요." });
    if (r.status === 404 || r.status >= 500) { lastStatus = r.status; continue; } // 없는 모델·일시 과부하(503)면 다음 모델 // 모델 이름이 바뀐 경우 다음 모델
    if (r.status === 429) return json(429, { code: "QUOTA", message: "오늘 무료 사용량을 다 썼어요. 내일 다시 시도해 주세요." });
    if (!r.ok) return json(502, { code: "UPSTREAM", message: `AI가 읽지 못했어요. (${r.status})` });
    const out = await r.json();
    const text: string = (out?.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || "").join("").trim();
    if (!text) return json(422, { code: "EMPTY", message: "사진에서 글자를 찾지 못했어요." });
    return json(200, { text, model });
  }
  if (lastStatus >= 500) return json(503, { code: "BUSY", message: "AI 서버가 잠시 바빠요. 잠시 후 다시 시도해 주세요." });
  return json(502, { code: "NO_MODEL", message: "사용할 수 있는 AI 모델을 찾지 못했어요." });
}

/**
 * 준비 상태만 알려 준다 (키 값은 절대 돌려주지 않음). 화면이 버튼을 보여 줄지 정할 때 사용.
 * ?check=1 이면 짧은 글 한 줄로 키·모델이 실제로 되는지 확인한다 (무료 사용량 1회).
 */
export async function GET(req: Request) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return json(200, { ready: false });
  if (new URL(req.url).searchParams.get("check") !== "1") return json(200, { ready: true });
  const tried: { model: string; status: number }[] = [];
  for (const model of MODELS) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "'확인'이라고만 답하세요." }] }] }),
    }).catch(() => null);
    tried.push({ model, status: r?.status ?? 0 });
    if (r?.ok) return json(200, { ready: true, ok: true, model, tried });
    if (r && r.status !== 404) break;
  }
  return json(200, { ready: true, ok: false, tried });
}
