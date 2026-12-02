import { RULES, type Finding } from "./engine";

export type Range = [number, number];

/** 조항 글에서 이 항목이 걸린 부분의 위치들. 숫자 기준 규칙은 기준을 넘는 숫자를 강조한다. */
export function rangesFor(f: Finding, text: string): Range[] {
  if (f.ruleId === "penalty_high") {
    return [...text.matchAll(/(\d+(?:\.\d+)?)\s*(?:%|퍼센트)/g)]
      .filter((m) => parseFloat(m[1]) >= 30)
      .map((m) => [m.index!, m.index! + m[0].length] as Range);
  }
  if (f.ruleId === "late_pay") {
    return [...text.matchAll(/(\d+)\s*일/g)]
      .filter((m) => parseInt(m[1], 10) >= 60)
      .map((m) => [m.index!, m.index! + m[0].length] as Range);
  }
  const rule = RULES.find((r) => r.id === f.ruleId);
  const h = rule?.find(text);
  if (h && h.at >= 0 && h.text) return [[h.at, h.at + h.text.length]];
  return [];
}

/** 글을 [보통, 강조, 보통, …] 조각으로 나눈다 */
export function pieces(text: string, ranges: Range[]): { t: string; on: boolean }[] {
  const rs = [...ranges].sort((a, b) => a[0] - b[0]);
  const out: { t: string; on: boolean }[] = [];
  let i = 0;
  for (const [s, e] of rs) {
    if (s < i) continue;
    if (s > i) out.push({ t: text.slice(i, s), on: false });
    out.push({ t: text.slice(s, e), on: true });
    i = e;
  }
  if (i < text.length) out.push({ t: text.slice(i), on: false });
  return out;
}
