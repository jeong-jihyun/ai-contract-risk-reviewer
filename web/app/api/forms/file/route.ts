/**
 * 법제처 별표·서식 파일 중계 — 폰 브라우저가 law.go.kr 파일을 직접 읽을 수 없어서(CORS) 서버가 받아 넘겨준다.
 * GET ?seq=숫자&type=pdf  → PDF 그대로 (폰에서 pdf.js로 글자 꺼냄)
 * GET ?seq=숫자&type=hwp  → { text } (서버에서 한글 파일 글자 꺼냄)
 */
import { hwpToText, HwpError } from "@/lib/hwp";

export const runtime = "nodejs";
export const maxDuration = 30;

const SITE = "https://ai-contract-risk-reviewer.vercel.app";
const MAX = 20 * 1024 * 1024;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": status === 200 ? "public, s-maxage=86400" : "no-store" } });

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const seq = sp.get("seq") || "";
  const type = sp.get("type") === "pdf" ? "pdf" : "hwp";
  if (!/^\d{1,12}$/.test(seq)) return json(400, { code: "BAD_SEQ", message: "파일 번호가 올바르지 않아요." });

  let r: Response;
  try {
    r = await fetch(`https://www.law.go.kr/LSW/flDownload.do?flSeq=${seq}`, {
      headers: { referer: SITE + "/", origin: SITE },
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    return json(502, { code: "FETCH", message: "법제처에서 파일을 받지 못했어요. 잠시 뒤 다시 해 주세요." });
  }
  if (!r.ok) return json(502, { code: "FETCH", message: `법제처에서 파일을 받지 못했어요. (${r.status})` });
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > MAX) return json(413, { code: "TOO_BIG", message: "파일이 너무 커요(20MB 넘음)." });
  if (buf.length < 8) return json(502, { code: "EMPTY", message: "법제처에서 빈 파일이 왔어요." });

  const head = buf.subarray(0, 8).toString("hex");
  const isPdf = head.startsWith("25504446"); // %PDF
  const isOle = head === "d0cf11e0a1b11ae1";
  const isZip = head.startsWith("504b0304");

  if (type === "pdf") {
    if (!isPdf) return json(415, { code: "NOT_PDF", message: "PDF 파일이 아니에요.", head: buf.subarray(0, 200).toString("utf8").replace(/[^\x20-\x7e가-힣]/g, "") });
    return new Response(new Uint8Array(buf), { headers: { "content-type": "application/pdf", "cache-control": "public, s-maxage=86400" } });
  }

  if (!isOle && !isZip) {
    if (isPdf) return json(415, { code: "IS_PDF", message: "한글 파일이 아니라 PDF예요." });
    return json(415, { code: "NOT_HWP", message: "한글 파일 형식이 아니에요.", head: buf.subarray(0, 200).toString("utf8").replace(/[^\x20-\x7e가-힣]/g, "") });
  }
  try {
    const text = hwpToText(buf);
    if (text.replace(/\s/g, "").length < 20) return json(422, { code: "NO_TEXT", message: "한글 파일에서 글자를 거의 찾지 못했어요. PDF를 이용해 주세요." });
    return json(200, { text, chars: text.length });
  } catch (e) {
    return json(422, { code: "HWP", message: e instanceof HwpError ? e.message : "한글 파일에서 글자를 꺼내지 못했어요." });
  }
}
