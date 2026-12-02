"use client";
import { useEffect, useState } from "react";
import { loadSettings, saveSettings, purgeExpired, clearHistory, listHistory, historySizeKB, type Settings } from "@/lib/history";
import { clearDraft } from "@/lib/store";
import { RULES, EXPECTED, RULE_VERSION } from "@/lib/engine";
import { SUGGEST } from "@/lib/suggest";
import { HighIcon, MediumIcon, InfoIcon } from "@/components/Icons";
import "./settings.css";

const DAYS = [
  { v: 0, t: "직접 지울 때까지" },
  { v: 7, t: "7일" },
  { v: 30, t: "30일" },
  { v: 90, t: "90일" },
];
const LV = { 높음: HighIcon, 중간: MediumIcon, 참고: InfoIcon } as const;

export default function SettingsPage() {
  const [s, setS] = useState<Settings | null>(null);
  const [count, setCount] = useState(0);
  const [kb, setKb] = useState(0);
  const [toast, setToast] = useState("");
  const [openRule, setOpenRule] = useState<string | null>(null);

  function refresh() {
    setS(loadSettings());
    setCount(listHistory().length);
    setKb(historySizeKB());
  }
  useEffect(refresh, []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 2200);
    return () => clearTimeout(id);
  }, [toast]);
  if (!s) return null;

  function update(p: Partial<Settings>, msg = "저장했어요.") {
    const n = { ...s!, ...p };
    saveSettings(n);
    setS(n);
    setToast(msg);
  }
  function setDays(v: number) {
    if (v && !confirm(`보관 기간을 ${v}일로 바꿀까요?\n${v}일이 지난 기록은 바로 지워지고 되돌릴 수 없어요.`)) return;
    saveSettings({ ...s!, retentionDays: v });
    const n = purgeExpired();
    refresh();
    setToast(n ? `보관 기간을 바꾸고 오래된 기록 ${n}건을 지웠어요.` : "보관 기간을 바꿨어요.");
  }
  function wipe() {
    if (!confirm(`이 폰에 저장된 검토 기록 ${count}건, 쓰던 글, 내 이름·답장 메일을 모두 지울까요?\n지운 내용은 되돌릴 수 없어요.`)) return;
    clearHistory();
    clearDraft();
    try { sessionStorage.clear(); localStorage.removeItem("cc.replyTo.v1"); } catch { /* 무시 */ }
    saveSettings({ retentionDays: s!.retentionDays });
    refresh();
    setToast("모두 지웠어요.");
  }

  return (
    <>
      <div className="eyebrow">Settings</div>
      <h1>설정</h1>

      <div className="section-head"><h2>기록 보관</h2></div>
      <div className="card">
        <p className="set-label">보관 기간</p>
        <div className="chips" role="radiogroup" aria-label="보관 기간">
          {DAYS.map((d) => (
            <button key={d.v} role="radio" aria-checked={s.retentionDays === d.v} className={s.retentionDays === d.v ? "on" : ""} onClick={() => setDays(d.v)}>{d.t}</button>
          ))}
        </div>
        <p className="hint">기간이 지난 기록은 앱을 열 때 자동으로 지워져요. 지금 {count}건 · 약 {kb}KB</p>
        <button className="danger-btn" onClick={wipe}>이 폰의 기록·쓰던 글 모두 지우기</button>
      </div>

      <div className="section-head"><h2>내 정보</h2></div>
      <div className="card">
        <p className="set-label">계약서에서 나는 보통</p>
        <div className="chips" role="radiogroup" aria-label="기본 입장">
          {(["갑", "을", "모름"] as const).map((v) => (
            <button key={v} role="radio" aria-checked={s.defaultSide === v} className={s.defaultSide === v ? "on" : ""} onClick={() => update({ defaultSide: v })}>{v === "모름" ? "정하지 않음" : `${v}이에요`}</button>
          ))}
        </div>
        <p className="hint">새 검토의 AI 해설에 기본으로 쓰여요. 검토마다 바꿀 수 있어요.</p>
        <div className="field">
          <label htmlFor="my-name">메시지에 넣을 내 이름</label>
          <input id="my-name" value={s.myName || ""} onChange={(e) => setS({ ...s, myName: e.target.value })} onBlur={() => update({ myName: s.myName?.trim() })} placeholder="예: 정지현 (AI 메시지의 ○○ 드림 자리)" maxLength={30} />
        </div>
        <div className="field">
          <label htmlFor="my-mail">답장 받을 내 메일</label>
          <input id="my-mail" type="email" inputMode="email" value={s.replyTo || ""} onChange={(e) => setS({ ...s, replyTo: e.target.value })} onBlur={() => update({ replyTo: s.replyTo?.trim() })} placeholder="메일 보내기 때 자동으로 넣어요" />
        </div>
        <p className="hint">내 정보는 이 폰에만 저장돼요.</p>
      </div>

      <div className="section-head"><h2>어떤 문구를 찾나요</h2><span className="muted">규칙 {RULES.length}개</span></div>
      <div className="rules">
        {RULES.map((r) => {
          const Icon = LV[r.level];
          const open = openRule === r.id;
          return (
            <div className="rule" key={r.id}>
              <button className="rule-head" aria-expanded={open} onClick={() => setOpenRule(open ? null : r.id)}>
                <span className={`chip chip-${r.level === "높음" ? "high" : r.level === "중간" ? "medium" : "info"}`}><Icon /> {r.level}</span>
                <span className="rule-title">{r.title}</span>
                <span aria-hidden>{open ? "▲" : "▼"}</span>
              </button>
              {open && (
                <div className="rule-body">
                  <p>{r.why}</p>
                  <p className="hint">물어볼 것: {r.ask}</p>
                  {SUGGEST[r.id] && <p className="hint">문구 예시: {SUGGEST[r.id]}</p>}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="hint" style={{ marginTop: 8 }}>빠진 내용 점검: {Object.keys(EXPECTED).join(", ")} · 규칙 버전 {RULE_VERSION}</p>

      <div className="section-head"><h2>개인정보·서비스 안내</h2></div>
      <div className="card notice-list">
        <p><b>폰에만 저장</b> 계약서 글, 검토 기록, AI 해설 결과, 내 이름·메일은 이 폰 브라우저에만 저장돼요. 서버에 보관하지 않아요.</p>
        <p><b>밖으로 보내는 경우</b> ① [AI 해설 보기]: 그 조항 문장 1개를 구글 Gemini로 ② [AI로 다시 읽기]: 사진을 구글 Gemini로 ③ [메일 보내기]: 메일 내용을 Brevo로. 모두 동의하거나 직접 누를 때만 보내고, 이 앱은 그 내용을 저장하지 않아요.</p>
        <p><b>규칙 검토</b> 계약서 글자 읽기(사진·PDF 포함)와 규칙 검토는 폰 안에서만 해요.</p>
        <p><b>법률 자문 아님</b> 이 앱은 검토 보조 도구예요. 기준 수치(위약금 30%, 대금 60일)와 문구 예시는 법률 검토를 받지 않았고, AI 해설은 틀릴 수 있어요. 중요한 계약은 변호사 등 전문가에게 확인하세요.</p>
      </div>

      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
