/**
 * 완성한 글을 워드(.docx)·한글(.hwpx) 파일로 만든다. 모두 폰 안에서 만들고 서버로 보내지 않는다.
 * - .docx: docx 라이브러리, A4, 맑은 고딕 11pt
 * - .hwpx: python-hwpx의 빈 문서 틀(/templates/skeleton.hwpx, Apache-2.0)에 본문만 바꿔 넣음
 *   (한/글이 줄 배치를 다시 계산하도록 linesegarray는 넣지 않고, 탭은 폭 없는 <hp:tab/>)
 */

const xmlEsc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
    // XML에 쓸 수 없는 제어문자 제거
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "");

export function safeName(title: string): string {
  return (title.replace(/[\\/:*?"<>|\r\n]+/g, " ").replace(/\s+/g, " ").trim() || "문서").slice(0, 60);
}

export async function toDocx(title: string, text: string): Promise<Blob> {
  const { Document, Packer, Paragraph, TextRun, Tab } = await import("docx");
  const lines = text.replace(/\r/g, "").split("\n");
  const doc = new Document({
    creator: "ClearClause",
    title,
    styles: { default: { document: { run: { font: "맑은 고딕", size: 22 }, paragraph: { spacing: { after: 60, line: 300 } } } } },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1418, bottom: 1418, left: 1418, right: 1418 } } },
      children: lines.map((l) => new Paragraph({
        children: l.split("\t").flatMap((p, i) => (i === 0 ? [new TextRun(p)] : [new TextRun({ children: [new Tab()] }), new TextRun(p)])),
      })),
    }],
  });
  return Packer.toBlob(doc);
}

function hwpxParagraph(id: number, line: string): string {
  const runs = line.split("\t").map(xmlEsc).join("<hp:tab/>");
  return `<hp:p id="${id}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="0">${runs ? `<hp:t>${runs}</hp:t>` : "<hp:t/>"}</hp:run></hp:p>`;
}

/** 빈 문서 틀의 section0.xml에 본문을 넣는다 (첫 문단의 구역 설정 secPr는 그대로 둠) */
export function buildSection(template: string, text: string): string {
  const lines = text.replace(/\r/g, "").split("\n");
  // 첫 문단: secPr 뒤의 빈 글 칸에 첫 줄을 넣고, 옛 줄 배치 정보는 지움
  const first = lines.shift() ?? "";
  const firstRuns = first.split("\t").map(xmlEsc).join("<hp:tab/>");
  let sec = template.replace(/<hp:linesegarray>[\s\S]*?<\/hp:linesegarray>/g, "");
  const emptyRun = '<hp:run charPrIDRef="0"><hp:t/></hp:run>';
  const at = sec.lastIndexOf(emptyRun);
  if (at < 0) throw new Error("한글 문서 틀이 예상과 달라요.");
  sec = sec.slice(0, at) + `<hp:run charPrIDRef="0">${firstRuns ? `<hp:t>${firstRuns}</hp:t>` : "<hp:t/>"}</hp:run>` + sec.slice(at + emptyRun.length);
  const rest = lines.map((l, i) => hwpxParagraph(i + 1, l)).join("");
  return sec.replace(/<\/hs:sec>\s*$/, `${rest}</hs:sec>`);
}

export async function toHwpx(title: string, text: string): Promise<Blob> {
  const { unzipSync, zipSync, strToU8, strFromU8 } = await import("fflate");
  const res = await fetch("/templates/skeleton.hwpx");
  if (!res.ok) throw new Error("한글 문서 틀을 불러오지 못했어요.");
  const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
  files["Contents/section0.xml"] = strToU8(buildSection(strFromU8(files["Contents/section0.xml"]), text));
  files["Preview/PrvText.txt"] = strToU8(text.slice(0, 1000).replace(/\n/g, "\r\n"));
  // 제목(문서 정보)
  const hpf = strFromU8(files["Contents/content.hpf"]);
  files["Contents/content.hpf"] = strToU8(hpf.replace(/<opf:title\s*\/>|<opf:title>[\s\S]*?<\/opf:title>/, `<opf:title>${xmlEsc(title)}</opf:title>`));
  // mimetype은 맨 앞, 압축하지 않음 (한/글이 형식을 알아보는 기준)
  const ordered: Record<string, [Uint8Array, { level: 0 | 6 }]> = { mimetype: [files.mimetype, { level: 0 }] };
  for (const [k, v] of Object.entries(files)) if (k !== "mimetype") ordered[k] = [v, { level: 6 }];
  const zipped = zipSync(ordered);
  return new Blob([zipped], { type: "application/hwp+zip" });
}

/** 파일 내려받기 (폰 브라우저) */
export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
