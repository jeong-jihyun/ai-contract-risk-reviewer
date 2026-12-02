/**
 * 파일·사진에서 계약서 글자를 꺼낸다. 모두 폰 브라우저 안에서 실행된다.
 * - 글자 PDF: pdf.js로 글자 층을 바로 읽음
 * - 스캔 PDF·사진: 쪽을 그림으로 그려 Tesseract(한글+영문) OCR
 * - DOCX: mammoth로 본문 글자만
 * - TXT: UTF-8, 깨지면 EUC-KR로 다시 읽음
 * 어떤 경우에도 이 파일은 서버로 아무것도 보내지 않는다. (Gemini 다시 읽기는 api/ocr, 사용자 동의 후)
 */

export type Method = "pdf-text" | "ocr" | "docx" | "txt";
export interface Progress { label: string; done: number; total: number }
export interface Extracted {
  text: string;
  method: Method;
  pages: number;
  /** OCR 평균 신뢰도 0~100 (OCR일 때만) */
  confidence?: number;
  /** OCR한 쪽의 작은 JPEG (Gemini로 다시 읽을 때만 사용, 폰 메모리에만 있음) */
  images?: Blob[];
  notes: string[];
}

export const MAX_FILE_MB = 20;
export const MAX_OCR_PAGES = 10;
const MAX_TEXT_PAGES = 60;

export class ExtractError extends Error {}

const ext = (name: string) => name.toLowerCase().split(".").pop() || "";

export function kindOf(f: File): "pdf" | "image" | "docx" | "txt" | "hwp" | "doc" | "unknown" {
  const e = ext(f.name);
  if (f.type === "application/pdf" || e === "pdf") return "pdf";
  if (f.type.startsWith("image/") || ["jpg", "jpeg", "png", "webp", "heic", "heif", "bmp"].includes(e)) return "image";
  if (e === "docx") return "docx";
  if (e === "doc") return "doc";
  if (e === "hwp" || e === "hwpx") return "hwp";
  if (f.type.startsWith("text/") || e === "txt" || e === "md") return "txt";
  return "unknown";
}

/* ---------- 줄 잇기 ---------- */
export interface Line { text: string; left: number; right: number }
const HANGUL_END = /[가-힣]$/;
const HANGUL_START = /^[가-힣]/;
const NEW_ITEM = /^\s*(제\s*\d+\s*조|\d+[.)]\s|[①-⑳]|[가-하][.)]\s|[-•·※]\s?)/;
const SENT_END = /[.。:;)\]」』]$|다$/;

/**
 * 종이 폭이 꽉 차서 넘어간 줄(오른쪽 끝이 가장 긴 줄의 92% 이상)만 다음 줄과 잇는다.
 * 한글 글자 단위 줄바꿈('자동으로 갱 / 신된다')은 붙이고, 그 밖에는 띄어 쓴다.
 * 규칙 엔진이 줄바꿈 때문에 '자동으로 갱신' 같은 문구를 놓치지 않게 하려는 것.
 */
export function unwrapLines(lines: Line[]): string {
  const rows = lines.filter((l) => l.text.trim());
  if (!rows.length) return "";
  const maxRight = Math.max(...rows.map((l) => l.right));
  const minLeft = Math.min(...rows.map((l) => l.left));
  const width = Math.max(1, maxRight - minLeft);
  let out = rows[0].text.trim();
  for (let i = 1; i < rows.length; i++) {
    const prev = rows[i - 1], cur = rows[i].text.trim();
    const full = prev.right - minLeft >= width * 0.92;
    const p = prev.text.trim();
    if (full && !NEW_ITEM.test(cur) && !(SENT_END.test(p) && prev.right - minLeft < width * 0.97)) {
      out += HANGUL_END.test(p) && HANGUL_START.test(cur) ? cur : " " + cur;
    } else out += "\n" + cur;
  }
  return out;
}

/* ---------- 그림 준비 ---------- */
function canvasOf(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** 사진 → 긴 변 2200px 이하, 흑백·대비 보정한 캔버스 (OCR 인식률 개선) */
async function imageToCanvas(file: Blob): Promise<HTMLCanvasElement> {
  let bmp: ImageBitmap | HTMLImageElement;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
  } catch {
    bmp = await new Promise<HTMLImageElement>((ok, no) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => no(new ExtractError("이 사진 형식은 열 수 없어요. JPG나 PNG로 바꿔 주세요. (아이폰 HEIC는 '가장 호환성 높은' 설정 권장)"));
      img.src = URL.createObjectURL(file);
    });
  }
  const w = "naturalWidth" in bmp ? bmp.naturalWidth : bmp.width;
  const h = "naturalHeight" in bmp ? bmp.naturalHeight : bmp.height;
  const scale = Math.min(1, 2200 / Math.max(w, h));
  const c = canvasOf(w * scale, h * scale);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  grayscale(c);
  return c;
}

function grayscale(c: HTMLCanvasElement) {
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const d = ctx.getImageData(0, 0, c.width, c.height);
  const p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const g = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
    const v = Math.max(0, Math.min(255, (g - 128) * 1.35 + 128)); // 대비 약간 올림
    p[i] = p[i + 1] = p[i + 2] = v;
  }
  ctx.putImageData(d, 0, 0);
}

/** Gemini용 작은 사본 (긴 변 1600px, JPEG) */
function smallJpeg(c: HTMLCanvasElement): Promise<Blob> {
  const s = Math.min(1, 1600 / Math.max(c.width, c.height));
  const t = canvasOf(c.width * s, c.height * s);
  t.getContext("2d")!.drawImage(c, 0, 0, t.width, t.height);
  return new Promise((ok, no) => t.toBlob((b) => (b ? ok(b) : no(new ExtractError("그림을 만들지 못했어요."))), "image/jpeg", 0.82));
}

/* ---------- OCR ---------- */
type TWorker = Awaited<ReturnType<typeof import("tesseract.js")["createWorker"]>>;
let workerP: Promise<TWorker> | null = null;
let onOcrLoad: ((p: Progress) => void) | null = null;
let ocrPage = { i: 0, n: 1 }; // 지금 인식 중인 쪽 (진행 막대가 쪽 안에서도 움직이게)

async function ocrWorker(progress: (p: Progress) => void): Promise<TWorker> {
  onOcrLoad = progress;
  if (!workerP) {
    workerP = (async () => {
      const { createWorker } = await import("tesseract.js");
      return createWorker(["kor", "eng"], 1, {
        // 이 앱 주소에 올려 둔 파일만 사용 (외부 CDN 안 씀) — scripts/copy-assets.cjs
        workerPath: "/tess/worker.min.js",
        corePath: "/tess/",
        langPath: "/tess/lang",
        logger: (m) => {
          if (m.status === "recognizing text")
            onOcrLoad?.({ label: `글자 인식 중 (${ocrPage.i + 1}/${ocrPage.n}쪽)`, done: ocrPage.i + (m.progress || 0), total: ocrPage.n });
          else if (m.status?.includes("loading") || m.status?.includes("initializ"))
            onOcrLoad?.({ label: "글자 인식 준비 중 (처음 한 번 한글 데이터를 받아요)", done: Math.round((m.progress || 0) * 100), total: 100 });
        },
      });
    })().catch((e) => {
      workerP = null;
      throw new ExtractError("글자 인식 도구를 불러오지 못했어요. 인터넷 연결을 확인해 주세요. (" + (e?.message || e) + ")");
    });
  }
  return workerP;
}

async function ocrCanvases(cs: HTMLCanvasElement[], progress: (p: Progress) => void) {
  const w = await ocrWorker(progress);
  const texts: string[] = [];
  let conf = 0;
  for (let i = 0; i < cs.length; i++) {
    ocrPage = { i, n: cs.length };
    progress({ label: `글자 인식 중 (${i + 1}/${cs.length}쪽)`, done: i, total: cs.length });
    const r = await w.recognize(cs[i], {}, { text: true, blocks: true });
    const lines: Line[] = [];
    for (const b of r.data.blocks || []) {
      for (const pa of b.paragraphs) {
        for (const ln of pa.lines) lines.push({ text: ln.text.replace(/\n$/, ""), left: ln.bbox.x0, right: ln.bbox.x1 });
        lines.push({ text: "", left: 0, right: 0 });
      }
    }
    texts.push(tidyOcr(lines.length ? unwrapLines(lines) : r.data.text));
    conf += r.data.confidence;
  }
  progress({ label: "글자 인식 완료", done: cs.length, total: cs.length });
  return { text: texts.join("\n\n"), confidence: Math.round(conf / cs.length) };
}

/** OCR 결과 다듬기: 한글 사이 쓸데없는 띄어쓰기, '제 1 조' 모양 정리 */
export function tidyOcr(t: string): string {
  return t
    .replace(/\r/g, "")
    .replace(/([가-힣])\s(?=[가-힣]\s[가-힣]\s)/g, "$1") // '계 약 서' 같은 글자 사이 공백
    .replace(/제\s*([0-9lIO|]{1,3})\s*조/g, (_, n: string) => `제${n.replace(/[lI|]/g, "1").replace(/O/g, "0")}조`)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/* ---------- PDF ---------- */
async function loadPdf(file: File) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  try {
    return await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  } catch (e) {
    const msg = String((e as Error)?.name || e);
    if (msg.includes("Password")) throw new ExtractError("암호가 걸린 PDF는 열 수 없어요. 암호를 풀고 다시 저장해 주세요.");
    throw new ExtractError("PDF를 열지 못했어요. 파일이 손상됐을 수 있어요.");
  }
}

async function fromPdf(file: File, progress: (p: Progress) => void): Promise<Extracted> {
  const doc = await loadPdf(file);
  const n = doc.numPages;
  const notes: string[] = [];
  const pageTexts: string[] = [];
  const upto = Math.min(n, MAX_TEXT_PAGES);
  if (n > upto) notes.push(`${n}쪽 중 앞 ${upto}쪽만 읽었어요.`);
  for (let i = 1; i <= upto; i++) {
    progress({ label: `PDF 글자 읽는 중 (${i}/${upto}쪽)`, done: i - 1, total: upto });
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    const lines: Line[] = [];
    let cur: Line = { text: "", left: Infinity, right: -Infinity };
    for (const it of tc.items as { str?: string; hasEOL?: boolean; transform?: number[]; width?: number }[]) {
      if (typeof it.str !== "string") continue;
      if (it.str) {
        const x = it.transform?.[4] ?? 0;
        if (it.str.trim()) { cur.left = Math.min(cur.left, x); cur.right = Math.max(cur.right, x + (it.width || 0)); }
        cur.text += it.str;
      }
      if (it.hasEOL) { lines.push(cur); cur = { text: "", left: Infinity, right: -Infinity }; }
    }
    if (cur.text) lines.push(cur);
    pageTexts.push(unwrapLines(lines.map((l) => (isFinite(l.left) ? l : { ...l, left: 0, right: 0 }))));
  }
  const chars = pageTexts.join("").replace(/\s/g, "").length;
  // 쪽당 글자가 거의 없으면 스캔 PDF로 보고 OCR
  if (chars >= 30 * upto * 0.5) {
    progress({ label: "PDF 글자 읽기 완료", done: upto, total: upto });
    return { text: pageTexts.join("\n\n"), method: "pdf-text", pages: upto, notes };
  }
  const ocrN = Math.min(n, MAX_OCR_PAGES);
  if (n > ocrN) notes.push(`스캔 PDF는 앞 ${ocrN}쪽만 글자 인식해요.`);
  notes.push("글자가 없는 스캔 PDF라 그림에서 글자를 인식했어요.");
  const canvases: HTMLCanvasElement[] = [];
  for (let i = 1; i <= ocrN; i++) {
    progress({ label: `쪽 그림 만드는 중 (${i}/${ocrN}쪽)`, done: i - 1, total: ocrN });
    const page = await doc.getPage(i);
    const vp0 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: Math.min(3, 2000 / Math.max(vp0.width, vp0.height)) });
    const c = canvasOf(vp.width, vp.height);
    await page.render({ canvas: c, viewport: vp }).promise;
    grayscale(c);
    canvases.push(c);
  }
  const r = await ocrCanvases(canvases, progress);
  const images = await Promise.all(canvases.map(smallJpeg));
  return { text: r.text, method: "ocr", pages: ocrN, confidence: r.confidence, images, notes };
}

/* ---------- 진입점 ---------- */
export async function extractFiles(files: File[], progress: (p: Progress) => void): Promise<Extracted> {
  if (!files.length) throw new ExtractError("파일을 골라 주세요.");
  for (const f of files) {
    if (f.size > MAX_FILE_MB * 1024 * 1024) throw new ExtractError(`${f.name}: ${MAX_FILE_MB}MB보다 큰 파일은 열 수 없어요.`);
  }
  const kinds = files.map(kindOf);

  // 사진 여러 장 = 쪽 순서대로
  if (kinds.every((k) => k === "image")) {
    if (files.length > MAX_OCR_PAGES) throw new ExtractError(`사진은 한 번에 ${MAX_OCR_PAGES}장까지 고를 수 있어요.`);
    const canvases: HTMLCanvasElement[] = [];
    for (let i = 0; i < files.length; i++) {
      progress({ label: `사진 준비 중 (${i + 1}/${files.length}장)`, done: i, total: files.length });
      canvases.push(await imageToCanvas(files[i]));
    }
    const r = await ocrCanvases(canvases, progress);
    const images = await Promise.all(canvases.map(smallJpeg));
    return { text: r.text, method: "ocr", pages: files.length, confidence: r.confidence, images, notes: [] };
  }
  if (files.length > 1) throw new ExtractError("PDF·DOCX·TXT는 한 번에 1개만 골라 주세요. (사진은 여러 장 가능)");

  const f = files[0];
  switch (kinds[0]) {
    case "pdf":
      return fromPdf(f, progress);
    case "docx": {
      progress({ label: "DOCX 읽는 중", done: 0, total: 1 });
      const mammoth = (await import("mammoth")).default;
      try {
        const r = await mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() });
        progress({ label: "DOCX 읽기 완료", done: 1, total: 1 });
        return { text: r.value.replace(/\n{3,}/g, "\n\n").trim(), method: "docx", pages: 1, notes: [] };
      } catch {
        throw new ExtractError("DOCX를 열지 못했어요. 파일이 손상됐거나 암호가 걸려 있을 수 있어요.");
      }
    }
    case "txt": {
      const buf = await f.arrayBuffer();
      let t = new TextDecoder("utf-8").decode(buf);
      const notes: string[] = [];
      if ((t.match(/\uFFFD/g) || []).length > 3) {
        t = new TextDecoder("euc-kr").decode(buf);
        notes.push("한글 인코딩(EUC-KR) 파일로 읽었어요.");
      }
      return { text: t.replace(/^\uFEFF/, "").trim(), method: "txt", pages: 1, notes };
    }
    case "hwp":
      throw new ExtractError("한글(HWP) 파일은 아직 열 수 없어요. 한글에서 [파일 → PDF로 저장] 후 PDF를 골라 주세요.");
    case "doc":
      throw new ExtractError("옛 워드(.doc) 파일은 열 수 없어요. 워드에서 .docx나 PDF로 저장해 주세요.");
    default:
      throw new ExtractError("지원하지 않는 파일이에요. PDF·사진(JPG·PNG)·DOCX·TXT를 골라 주세요.");
  }
}
