/**
 * 한글(HWP 5.x, HWPX) 파일에서 글자만 꺼낸다. 서버(api/forms/file)에서만 사용.
 * - HWP 5.x: OLE 복합 파일 → BodyText/SectionN 스트림(대개 압축) → PARA_TEXT 레코드
 * - HWPX: ZIP → Contents/sectionN.xml 의 <hp:t> 글자
 */
import CFB from "cfb";
import { inflateRawSync, inflateSync } from "node:zlib";

export class HwpError extends Error {}

type Entry = { name: string; content: Uint8Array };

function entries(buf: Buffer): Entry[] {
  const c = CFB.read(buf, { type: "buffer" });
  return c.FullPaths.map((p, i) => ({ name: p.replace(/^Root Entry\//, ""), content: (c.FileIndex[i]?.content || new Uint8Array()) as Uint8Array }));
}

const byNum = (a: Entry, b: Entry) => Number(a.name.match(/(\d+)\D*$/)?.[1] ?? 0) - Number(b.name.match(/(\d+)\D*$/)?.[1] ?? 0);

function inflate(u: Uint8Array): Buffer {
  const b = Buffer.from(u);
  try { return inflateRawSync(b); } catch { /* 아래 시도 */ }
  try { return inflateSync(b); } catch { return b; }
}

/** HWP 5.x PARA_TEXT(태그 67) 레코드의 UTF-16 글자를 꺼내고 제어문자를 정리 */
function sectionText(buf: Buffer): string {
  const out: string[] = [];
  let p = 0;
  while (p + 4 <= buf.length) {
    const h = buf.readUInt32LE(p);
    p += 4;
    const tag = h & 0x3ff;
    let size = h >>> 20;
    if (size === 0xfff) { if (p + 4 > buf.length) break; size = buf.readUInt32LE(p); p += 4; }
    if (p + size > buf.length) break;
    if (tag === 67) {
      let s = "";
      for (let i = 0; i + 1 < size; ) {
        const ch = buf.readUInt16LE(p + i);
        if (ch >= 32) { s += String.fromCharCode(ch); i += 2; continue; }
        // 1칸짜리 제어문자: 0, 10(줄바꿈), 13(문단 끝), 24~31
        if (ch === 0 || ch === 10 || ch === 13 || (ch >= 24 && ch <= 31)) {
          if (ch === 10) s += "\n";
          else if (ch === 30 || ch === 31) s += " "; // 묶음 빈칸·고정폭 빈칸
          i += 2;
          continue;
        }
        // 나머지(표·그림·탭 등)는 8칸(16바이트)짜리
        if (ch === 9) s += "\t";
        i += 16;
      }
      out.push(s.replace(/[ \t]+$/g, ""));
    }
    p += size;
  }
  return out.join("\n");
}

function hwp5(list: Entry[]): string {
  const header = list.find((e) => e.name === "FileHeader");
  if (!header) throw new HwpError("한글 파일 형식을 알아보지 못했어요.");
  const hb = Buffer.from(header.content);
  const flags = hb.length >= 40 ? hb.readUInt32LE(36) : 0;
  if (flags & 2) throw new HwpError("암호가 걸린 한글 파일이라 글자를 꺼낼 수 없어요.");
  if (flags & 4) throw new HwpError("배포용(읽기 전용) 한글 파일이라 글자를 꺼낼 수 없어요. PDF를 이용해 주세요.");
  const compressed = (flags & 1) === 1;
  const sections = list.filter((e) => /^BodyText\/Section\d+$/.test(e.name)).sort(byNum);
  if (!sections.length) throw new HwpError("한글 파일에서 본문을 찾지 못했어요.");
  return sections.map((s) => sectionText(compressed ? inflate(s.content) : Buffer.from(s.content))).join("\n");
}

const decodeXml = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, "&");

function hwpx(list: Entry[]): string {
  const sections = list.filter((e) => /^Contents\/section\d+\.xml$/i.test(e.name)).sort(byNum);
  if (!sections.length) throw new HwpError("한글(HWPX) 파일에서 본문을 찾지 못했어요.");
  return sections
    .map((s) => {
      const xml = Buffer.from(s.content).toString("utf8");
      // 글자(<hp:t>)와 문단 끝(</hp:p>)을 순서대로 읽음 — 표 안 문단도 순서 유지
      let out = "";
      for (const m of xml.matchAll(/<hp:t(?:\s[^>]*)?>([\s\S]*?)<\/hp:t>|<\/hp:p>|<hp:t\/>/g)) {
        if (m[0] === "</hp:p>") out += "\n";
        else if (m[1] !== undefined) out += decodeXml(m[1].replace(/<hp:tab[^>]*\/>/g, "\t").replace(/<[^>]+>/g, ""));
      }
      return out;
    })
    .join("\n");
}

export function hwpToText(buf: Buffer): string {
  const sig = buf.subarray(0, 4).toString("hex");
  let list: Entry[];
  try { list = entries(buf); } catch { throw new HwpError("한글 파일을 열지 못했어요."); }
  const text = sig === "504b0304" ? hwpx(list) : hwp5(list);
  return text.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
}
