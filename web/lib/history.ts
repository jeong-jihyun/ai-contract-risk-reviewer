/** 검토 기록 — 이 폰 브라우저(localStorage)에만 저장. 서버로 보내지 않는다. */
import type { ReviewResult } from "./engine";

const KEY = "cc.history.v1";
const SETTINGS = "cc.settings.v1";

export interface HistoryItem {
  id: string;
  title: string;
  text: string;
  result: ReviewResult;
  createdAt: number;
  checked?: number[];
  side?: "갑" | "을" | "모름";
  aiAgreed?: boolean;
  ai?: Record<number, { plain: string; risks: string[]; rewrites: string[]; subject: string; message: string; model?: string; at: number }>;
}
export interface Settings { retentionDays: number; defaultSide?: "갑" | "을" | "모름"; myName?: string; replyTo?: string } // retentionDays 0 = 직접 지울 때까지

const ls = () => (typeof window === "undefined" ? undefined : window.localStorage);

export function loadSettings(): Settings {
  try {
    const s = { retentionDays: 0, ...JSON.parse(ls()?.getItem(SETTINGS) || "{}") };
    if (!s.replyTo) s.replyTo = ls()?.getItem("cc.replyTo.v1") || ""; // 8단계에서 쓰던 저장 위치
    return s;
  } catch {
    return { retentionDays: 0 };
  }
}
export function saveSettings(s: Settings) {
  try { ls()?.setItem(SETTINGS, JSON.stringify(s)); } catch { /* 무시 */ }
}

function read(): HistoryItem[] {
  try {
    const v = JSON.parse(ls()?.getItem(KEY) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** 저장. 공간이 모자라면 오래된 기록부터 지우고 다시 시도한다. 지운 개수를 돌려준다. */
function write(items: HistoryItem[]): { ok: boolean; dropped: number } {
  let list = [...items];
  let dropped = 0;
  while (true) {
    try {
      ls()?.setItem(KEY, JSON.stringify(list));
      return { ok: true, dropped };
    } catch {
      if (list.length <= 1) return { ok: false, dropped };
      list = list.slice(0, -1); // 가장 오래된 것(맨 뒤) 제거
      dropped++;
    }
  }
}

/** 보관 기간이 지난 기록 정리 */
export function purgeExpired(): number {
  const { retentionDays } = loadSettings();
  if (!retentionDays) return 0;
  const limit = Date.now() - retentionDays * 86400000;
  const all = read();
  const keep = all.filter((h) => h.createdAt >= limit);
  if (keep.length !== all.length) write(keep);
  return all.length - keep.length;
}

export function listHistory(): HistoryItem[] {
  purgeExpired();
  return read().sort((a, b) => b.createdAt - a.createdAt);
}

export const getHistory = (id: string) => read().find((h) => h.id === id) || null;

export function addHistory(h: Omit<HistoryItem, "id">): { id: string; ok: boolean; dropped: number } {
  const id = `${h.createdAt.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const r = write([{ ...h, id }, ...read()]);
  return { id, ...r };
}

export function updateHistory(id: string, patch: Partial<HistoryItem>) {
  write(read().map((h) => (h.id === id ? { ...h, ...patch } : h)));
}

export function removeHistory(id: string) {
  write(read().filter((h) => h.id !== id));
}

export function clearHistory() {
  try { ls()?.removeItem(KEY); } catch { /* 무시 */ }
}

/** 사용 중인 저장 공간(대략, KB) */
export function historySizeKB(): number {
  try { return Math.round(((ls()?.getItem(KEY) || "").length * 2) / 1024); } catch { return 0; }
}
