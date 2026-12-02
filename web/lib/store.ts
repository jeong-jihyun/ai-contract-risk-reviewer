/** 폰 브라우저 저장소. 사생활 보호 모드 등에서 저장이 막혀도 앱이 멈추지 않게 감싼다. */
import type { ReviewResult } from "./engine";

const DRAFT = "cc.draft.v1";
const CURRENT = "cc.current.v1";

export interface Draft { title: string; text: string; savedAt: number }
export interface CurrentReview { title: string; text: string; result: ReviewResult; createdAt: number }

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
export const saveCurrent = (c: CurrentReview) => set(ss(), CURRENT, c);
