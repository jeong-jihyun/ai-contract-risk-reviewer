"use client";
import { useRef, useState } from "react";
import type { Extracted, Progress } from "@/lib/extract";
import { MAX_FILE_MB, MAX_OCR_PAGES } from "@/lib/extract";
import "./FileImport.css";

const METHOD_LABEL: Record<Extracted["method"], string> = {
  "pdf-text": "PDF의 글자를 그대로 꺼냈어요.",
  ocr: "그림에서 글자를 인식했어요.",
  docx: "DOCX 문서의 글자를 꺼냈어요.",
  txt: "텍스트 파일을 읽었어요.",
};

export interface ImportInfo { extracted: Extracted; fileLabel: string }

export default function FileImport({ onText }: { onText: (text: string, info: ImportInfo) => void }) {
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [prog, setProg] = useState<Progress | null>(null);
  const [err, setErr] = useState("");

  async function run(list: FileList | null) {
    if (!list?.length) return;
    const files = [...list];
    setErr("");
    setProg({ label: "파일 여는 중", done: 0, total: 1 });
    try {
      const { extractFiles } = await import("@/lib/extract");
      const r = await extractFiles(files, setProg);
      if (!r.text.replace(/\s/g, "")) throw new Error("글자를 찾지 못했어요. 더 밝고 반듯하게 찍은 사진이나 다른 파일로 다시 해 주세요.");
      const label = files.length > 1 ? `사진 ${files.length}장` : files[0].name;
      onText(r.text, { extracted: r, fileLabel: label });
    } catch (e) {
      setErr((e as Error).message || "파일을 읽지 못했어요.");
    } finally {
      setProg(null);
      if (camRef.current) camRef.current.value = "";
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const pct = prog ? Math.round((prog.done / Math.max(1, prog.total)) * 100) : 0;

  return (
    <div className="card import" style={{ marginTop: 12 }}>
      <p style={{ fontWeight: 700 }}>파일·사진에서 글 가져오기</p>
      <p className="muted" style={{ marginTop: 2 }}>PDF · 사진(JPG·PNG) · DOCX · TXT, 파일당 {MAX_FILE_MB}MB까지. 사진은 {MAX_OCR_PAGES}장까지 쪽 순서대로 골라 주세요.</p>

      <div className="import-btns">
        <button className="import-btn" onClick={() => camRef.current?.click()} disabled={!!prog}>
          <CamIcon /> 사진 찍기
        </button>
        <button className="import-btn" onClick={() => fileRef.current?.click()} disabled={!!prog}>
          <FolderIcon /> 파일·앨범에서 고르기
        </button>
      </div>
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => run(e.target.files)} />
      <input ref={fileRef} type="file" multiple hidden
        accept=".pdf,application/pdf,image/*,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.txt,text/plain,.hwp,.hwpx,.doc"
        onChange={(e) => run(e.target.files)} />

      {prog && (
        <div className="progress" role="status" aria-live="polite">
          <div className="progress-top"><span>{prog.label}</span><b>{pct}%</b></div>
          <div className="bar"><span style={{ width: `${pct}%` }} /></div>
          <p className="hint">파일은 이 폰 안에서만 처리돼요. 화면을 닫지 말아 주세요.</p>
        </div>
      )}
      {err && <p className="error" role="alert">{err}</p>}

      <ul className="tips">
        <li>사진은 그림자 없이 밝은 곳에서, 종이를 화면에 꽉 차게 반듯이 찍으면 잘 읽혀요.</li>
        <li>한글(HWP)은 [파일 → PDF로 저장] 후 골라 주세요.</li>
      </ul>
    </div>
  );
}

export function methodLabel(m: Extracted["method"]) { return METHOD_LABEL[m]; }

const CamIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13.5" r="3.5" /></svg>
);
const FolderIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>
);
