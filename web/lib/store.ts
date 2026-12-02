/** 폰 브라우저 저장소. 사생활 보호 모드 등에서 저장이 막혀도 앱이 멈추지 않게 감싼다. */
import type { ReviewResult } from "./engine";
import { addHistory, updateHistory, loadSettings, type HistoryItem } from "./history";

const DRAFT = "cc.draft.v1";
const CURRENT = "cc.current.v1";

export interface Draft { title: string; text: string; savedAt: number }
export interface CurrentReview { title: string; text: string; result: ReviewResult; createdAt: number; shown?: boolean; checked?: number[]; historyId?: string; dropped?: number; side?: Side; aiAgreed?: boolean; ai?: Record<number, AiNote> }
export type Side = "갑" | "을" | "모름";
export interface AiNote { plain: string; risks: string[]; rewrites: string[]; subject: string; message: string; model?: string; at: number }

function get<T>(store: Storage | undefined, key: string): T | null {
  try {
    const v = store?.getItem(key);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}
function set(store: Storage | undefined, key: string, v: unknown): boolean {
  try {
    store?.setItem(key, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
}
const ls = () => (typeof window === "undefined" ? undefined : window.localStorage);
const ss = () => (typeof window === "undefined" ? undefined : window.sessionStorage);

export const loadDraft = () => get<Draft>(ls(), DRAFT);
export const saveDraft = (d: Omit<Draft, "savedAt">) => set(ls(), DRAFT, { ...d, savedAt: Date.now() });
export const clearDraft = () => { try { ls()?.removeItem(DRAFT); } catch { /* 무시 */ } };

/** 방금 검토한 결과 (결과 화면으로 넘길 때만 사용, 탭을 닫으면 사라짐) */
export const loadCurrent = () => get<CurrentReview>(ss(), CURRENT);
/** 검토 결과를 저장하면서 쓰던 글도 바로 저장 (0.5초 자동 저장을 기다리지 않아도 돌아와서 고칠 수 있게) */
export const saveCurrent = (c: CurrentReview) => {
  if (!c.shown) saveDraft({ title: c.title, text: c.text });
  // 새 검토는 기록에 자동 저장 (원문 포함, 이 폰에만)
  if (!c.historyId) {
    const d = loadSettings().defaultSide;
    if (d && !c.side) c = { ...c, side: d };
    const h = addHistory({ title: c.title, text: c.text, result: c.result, createdAt: c.createdAt, checked: c.checked, side: c.side });
    if (h.ok) c = { ...c, historyId: h.id, dropped: h.dropped };
  } else if (c.checked) updateHistory(c.historyId, { checked: c.checked });
  return set(ss(), CURRENT, c);
};
/** 기록에서 다시 열기 (진행 화면 없이 결과로) */
export const openFromHistory = (h: HistoryItem) =>
  set(ss(), CURRENT, { title: h.title, text: h.text, result: h.result, createdAt: h.createdAt, checked: h.checked, historyId: h.id, shown: true, side: h.side, aiAgreed: h.aiAgreed, ai: h.ai });
/** 분석 진행 화면을 한 번 보여 줬다고 표시 (뒤로 가기로 돌아와도 다시 안 나오게) */
export const markShown = () => { const c = loadCurrent(); if (c) saveCurrent({ ...c, shown: true }); };
/** 상세 화면에서 '확인함'으로 표시한 항목 번호 (findings 순서) */
export const toggleChecked = (i: number): number[] => {
  const c = loadCurrent();
  if (!c) return [];
  const s = new Set(c.checked || []);
  if (s.has(i)) s.delete(i); else s.add(i);
  const checked = [...s].sort((a, b) => a - b);
  saveCurrent({ ...c, shown: true, checked });
  return checked;
};
/** 지금 검토에 값 덧붙이기 (기록에도 같이 반영) */
export const patchCurrent = (patch: Partial<CurrentReview>): CurrentReview | null => {
  const c = loadCurrent();
  if (!c) return null;
  const n = { ...c, ...patch, shown: true };
  set(ss(), CURRENT, n);
  if (n.historyId) updateHistory(n.historyId, { side: n.side, aiAgreed: n.aiAgreed, ai: n.ai, checked: n.checked });
  return n;
};

/* ③ 표준계약서 비교 — 이번 탭에서만 (sessionStorage) */
const COMPARE = "cc.compare.v1";
const PENDING_STD = "cc.pendingStd.v1";
export interface CompareSet { mineTitle: string; mineText: string; stdTitle: string; stdText: string; createdAt: number }
export const saveCompare = (c: Omit<CompareSet, "createdAt">) => set(ss(), COMPARE, { ...c, createdAt: Date.now() });
export const loadCompare = () => get<CompareSet>(ss(), COMPARE);
/** 양식 카드에서 [내 계약서와 비교]를 눌렀을 때, 내 계약서를 고르기 전까지 표준계약서를 잠시 보관 */
export const savePendingStd = (s: { title: string; text: string }) => set(ss(), PENDING_STD, s);
export const loadPendingStd = () => get<{ title: string; text: string }>(ss(), PENDING_STD);

/* 표준 서식 빈칸 채우기 — 다시 열어도 이어서 쓰도록 폰(localStorage)에 하나만 보관 */
const FILL = "cc.fill.v1";
export interface FillDoc { title: string; text: string; values: Record<number, string>; checks: Record<number, boolean>; updatedAt: number }
export const saveFill = (f: Omit<FillDoc, "updatedAt">) => set(ls(), FILL, { ...f, updatedAt: Date.now() });
export const loadFill = () => get<FillDoc>(ls(), FILL);
