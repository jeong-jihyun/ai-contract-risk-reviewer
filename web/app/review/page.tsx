"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { review, split } from "@/lib/engine";
import { SAMPLE_CONTRACT } from "@/lib/sample";
import { findPii, maskPii, summarize } from "@/lib/pii";
import { loadDraft, saveDraft, clearDraft, saveCurrent } from "@/lib/store";
import { ArrowIcon } from "@/components/Icons";
import FileImport, { methodLabel, type ImportInfo } from "@/components/FileImport";

const MAX = 50000;

function defaultTitle() {
  const d = new Date();
  return `계약서 (${d.getMonth() + 1}월 ${d.getDate()}일)`;
}

export default function ReviewInput() {
  const router = useRouter();
  const [tab, setTab] = useState<"paste" | "file">("paste");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [restored, setRestored] = useState(false);
  const [imported, setImported] = useState<ImportInfo | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiAgree, setAiAgree] = useState(false);
  const [aiProg, setAiProg] = useState("");
  const loaded = useRef(false);
  const textRef = useRef<HTMLTextAreaElement>(null);

  // 쓰던 글 불러오기
  useEffect(() => {
    const d = loadDraft();
    if (d && (d.text || d.title)) {
      setTitle(d.title);
      setText(d.text);
      setRestored(!!d.text);
    }
    loaded.current = true;
  }, []);

  // 쓰는 동안 0.5초마다 폰에 임시 저장
  useEffect(() => {
    if (!loaded.current) return;
    const id = setTimeout(() => {
      if (text || title) saveDraft({ title, text });
      else clearDraft();
    }, 500);
    return () => clearTimeout(id);
  }, [title, text]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 2200);
    return () => clearTimeout(id);
  }, [toast]);

  const clauses = useMemo(() => split(text), [text]);
  const pii = useMemo(() => findPii(text), [text]);
  const len = [...text].length;

  function changeText(v: string) {
    setText(v);
    setError("");
    setRestored(false);
  }

  async function pasteClipboard() {
    try {
      const v = await navigator.clipboard.readText();
      if (!v.trim()) return setToast("복사한 글이 없어요.");
      changeText(text ? text + "\n" + v : v);
      setToast("붙여넣었어요.");
    } catch {
      setToast("붙여넣기 권한이 없어요. 입력 칸을 길게 눌러 붙여넣어 주세요.");
      textRef.current?.focus();
    }
  }

  function putSample() {
    if (text.trim() && !confirm("지금 쓴 글을 샘플 계약서로 바꿀까요?")) return;
    changeText(SAMPLE_CONTRACT);
    if (!title) setTitle("용역 계약서 (샘플)");
  }

  function clearAll() {
    if (!confirm("제목과 계약서 내용을 모두 지울까요?")) return;
    setTitle("");
    changeText("");
    setAgree(false);
    clearDraft();
  }

  function onImported(t: string, info: ImportInfo) {
    if (text.trim() && !confirm("지금 입력 칸의 글을 가져온 글로 바꿀까요?\n[취소]를 누르면 뒤에 이어 붙여요.")) changeText(text + "\n\n" + t);
    else changeText(t);
    if (!title) setTitle(info.fileLabel.replace(/\.(pdf|docx|txt|jpe?g|png|webp|heic)$/i, ""));
    setImported(info);
    setAiOpen(false);
    setAiAgree(false);
    setTab("paste");
    setTimeout(() => document.getElementById("import-result")?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  }

  async function aiReread() {
    const imgs = imported?.extracted.images;
    if (!imgs?.length || !aiAgree || aiProg) return;
    const out: string[] = [];
    try {
      for (let i = 0; i < imgs.length; i++) {
        setAiProg(`AI가 읽는 중 (${i + 1}/${imgs.length}쪽)`);
        const fd = new FormData();
        fd.append("image", new File([imgs[i]], `page-${i + 1}.jpg`, { type: "image/jpeg" }));
        const r = await fetch("/api/ocr", { method: "POST", body: fd });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.message || `AI가 읽지 못했어요. (${r.status})`);
        out.push(j.text);
      }
      changeText(out.join("\n\n"));
      setImported({ ...imported!, extracted: { ...imported!.extracted, confidence: undefined, notes: [...imported!.extracted.notes, "AI(Gemini)로 다시 읽은 글이에요."] } });
      setAiOpen(false);
      setToast("AI로 다시 읽었어요. 원본과 한 번 비교해 주세요.");
    } catch (e) {
      setToast((e as Error).message);
    } finally {
      setAiProg("");
    }
  }

  function mask() {
    const r = maskPii(text);
    changeText(r.text);
    setToast(`${r.count}곳을 ●로 가렸어요.`);
  }

  function submit() {
    if (busy) return;
    if (!text.trim()) return setError("계약서 내용을 붙여넣거나 입력해 주세요.");
    if (len > MAX) return setError(`글이 너무 길어요. ${MAX.toLocaleString()}자 이하로 줄여 주세요.`);
    if (!agree) return setError("아래 확인 항목에 체크해 주세요.");
    setBusy(true);
    try {
      const result = review(text);
      const ok = saveCurrent({ title: title.trim() || defaultTitle(), text, result, createdAt: Date.now() });
      if (!ok) throw new Error("저장 공간이 부족해요.");
      router.push("/review/result");
    } catch (e) {
      setError((e as Error).message || "검토하지 못했어요. 다시 시도해 주세요.");
      setBusy(false);
    }
  }

  return (
    <>
      <div className="eyebrow">New review</div>
      <h1>계약서 검토 시작</h1>
      <p className="muted">계약서 내용을 붙여넣으면 주의 문구와 확인할 질문을 정리해요.</p>

      <div className="field">
        <label htmlFor="title">문서 이름 <span className="opt">(선택)</span></label>
        <input id="title" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)}
          placeholder="예: 용역 계약서 / 임대차 계약서" autoComplete="off" />
      </div>

      <div className="seg" role="tablist" aria-label="입력 방법">
        <button role="tab" aria-selected={tab === "paste"} onClick={() => setTab("paste")}>텍스트 붙여넣기</button>
        <button role="tab" aria-selected={tab === "file"} onClick={() => setTab("file")}>파일 선택</button>
      </div>

      {tab === "paste" ? (
        <div className="field" style={{ marginTop: 12 }}>
          <div className="label-row">
            <label htmlFor="contract">계약서 내용</label>
            <span className={`count${len > MAX ? " over" : ""}`}>{len.toLocaleString()}자</span>
          </div>
          <div className="tool-row">
            <button className="btn-small" onClick={pasteClipboard}>붙여넣기</button>
            <button className="btn-small" onClick={putSample}>샘플 넣기</button>
            {text && <button className="btn-small ghost" onClick={clearAll}>지우기</button>}
          </div>
          <textarea id="contract" ref={textRef} value={text} rows={11}
            onChange={(e) => changeText(e.target.value)}
            aria-invalid={!!error && !text.trim()}
            placeholder={"계약서 내용을 여기에 붙여넣으세요.\n\n예) 제1조 (계약기간) 본 계약은 ..."} />
          {restored && <p className="hint">쓰던 글을 불러왔어요. 이 폰에만 저장돼 있어요.</p>}
          {text.trim() && (
            <p className="hint">
              {clauses[0]?.no === "전체"
                ? "조항 번호(제1조, 1.)를 찾지 못해 글 전체를 하나로 검토해요."
                : `조항 ${clauses.length}개를 찾았어요 (${clauses[0].no}${clauses.length > 1 ? ` ~ ${clauses[clauses.length - 1].no}` : ""})`}
            </p>
          )}
        </div>
      ) : (
        <FileImport onText={onImported} />
      )}

      {imported && tab === "paste" && (
        <div className="card import-result" id="import-result">
          <p style={{ fontWeight: 700 }}>{imported.fileLabel}</p>
          <p className="muted">{methodLabel(imported.extracted.method)}{imported.extracted.method === "pdf-text" ? ` (${imported.extracted.pages}쪽)` : ""}</p>
          {imported.extracted.confidence !== undefined && (
            <p className={`conf${imported.extracted.confidence < 70 ? " low" : ""}`}>
              인식 확신도 약 {imported.extracted.confidence}% {imported.extracted.confidence < 70 ? "· 틀린 글자가 많을 수 있어요" : ""}
            </p>
          )}
          {imported.extracted.notes.map((n, i) => <p className="hint" key={i}>{n}</p>)}
          <p className="hint">꺼낸 글에 틀린 글자가 있을 수 있어요. 위 입력 칸에서 원본과 비교해 고쳐 주세요.</p>
          {imported.extracted.method === "ocr" && imported.extracted.images?.length ? (
            !aiOpen ? (
              <button className={`btn-small${(imported.extracted.confidence ?? 100) < 70 ? " strong" : ""}`} style={{ marginTop: 10 }} onClick={() => setAiOpen(true)}>
                AI(Gemini)로 다시 읽기
              </button>
            ) : (
              <div className="ai-consent">
                <p><b>사진 {imported.extracted.images.length}장이 구글 Gemini 서버로 보내져요.</b></p>
                <p className="hint">계약서 사진 속 이름·주소·계좌 같은 개인정보는 미리 가릴 수 없어요. 이 앱은 사진과 결과를 저장하지 않지만, 구글의 무료 이용 약관에 따라 처리돼요.</p>
                <label className="check">
                  <input type="checkbox" checked={aiAgree} onChange={(e) => setAiAgree(e.target.checked)} />
                  <span>위 내용을 이해했고 사진을 보내는 데 동의해요.</span>
                </label>
                <div className="tool-row" style={{ marginTop: 8 }}>
                  <button className="btn-small strong" disabled={!aiAgree || !!aiProg} onClick={aiReread}>{aiProg || "보내고 다시 읽기"}</button>
                  <button className="btn-small ghost" disabled={!!aiProg} onClick={() => setAiOpen(false)}>그만두기</button>
                </div>
              </div>
            )
          ) : null}
        </div>
      )}

      {pii.length > 0 && (
        <div className="notice warn" role="status">
          <p><b>개인정보처럼 보이는 부분이 있어요.</b><br />{summarize(pii)}</p>
          <button className="btn-small" onClick={mask}>●로 가리기</button>
        </div>
      )}

      <div className="notice">
        🔒 계약서 내용은 이 폰 브라우저 안에서만 검사하고 서버로 보내지 않아요. 쓰던 글은 이 폰에 임시 저장되며 [지우기]로 없앨 수 있어요.
      </div>

      <label className="check">
        <input type="checkbox" checked={agree} onChange={(e) => { setAgree(e.target.checked); setError(""); }} />
        <span>민감한 정보를 가렸는지 확인했고, 이 결과가 법률 자문이 아닌 검토 보조 정보라는 점을 이해했어요.</span>
      </label>

      {error && <p className="error" role="alert">{error}</p>}

      <button className="btn-primary" style={{ marginTop: 16 }} onClick={submit} disabled={busy} aria-busy={busy}>
        {busy ? "검토하는 중…" : <>계약서 검토하기 <ArrowIcon /></>}
      </button>

      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
