/**
 * 계약서 주의 조항 규칙 엔진 — contractrev(Python)를 그대로 옮긴 것.
 * 폰 브라우저 안에서만 실행되며 계약서 내용을 밖으로 보내지 않는다.
 * 기준 수치(위약금 30%, 대금 60일)와 문구는 예시이며 변호사 검토를 받지 않았다.
 * 결과가 Python과 같은지는 web/scripts/parity.mjs 로 확인한다.
 */

export type Level = "높음" | "중간" | "참고";
export const HIGH: Level = "높음";
export const MID: Level = "중간";
export const LOW: Level = "참고";
export const RULE_VERSION = "2026-12-02.1";

export interface Clause { no: string; title: string; text: string }
export interface Finding {
  ruleId: string;
  clause: string;
  title: string;
  level: Level;
  why: string;
  ask: string;
  snippet: string;
  /** 조항 글 안에서 걸린 문구 위치 (강조용, 없으면 -1) */
  at: number;
}
export interface ReviewResult {
  clauses: Clause[];
  findings: Finding[];
  missing: string[];
  counts: Record<Level, number>;
  ruleVersion: string;
}

/* ---------- 조항 나누기 (clauses.py) ---------- */
export function split(text: string): Clause[] {
  const t = text.replace(/\r\n/g, "\n");
  let ms = [...t.matchAll(/^\s*(제\s*\d+\s*조[^\n]*)/gm)];
  if (!ms.length) ms = [...t.matchAll(/^\s*(\d+\.\s[^\n]*)/gm)];
  if (!ms.length) return t.trim() ? [{ no: "전체", title: "", text: t.trim() }] : [];
  return ms.map((m, i) => {
    const start = m.index!;
    const end = i + 1 < ms.length ? ms[i + 1].index! : t.length;
    const head = m[1].trim();
    const no = head.match(/제\s*\d+\s*조|\d+\./)![0].replace(/ /g, "");
    return { no, title: head, text: t.slice(start, end).trim() };
  });
}

/* ---------- 규칙 (rules.py) ---------- */
type Hit = { text: string; at: number } | null;
const re = (p: RegExp, t: string): Hit => {
  const m = p.exec(t);
  return m ? { text: m[0], at: m.index } : null;
};
/** Python의 `조건 and any(...)` — 걸리면 True만 남아 문구는 빈 값 */
const flag = (ok: boolean): Hit => (ok ? { text: "", at: -1 } : null);

const pct = (t: string) => [...t.matchAll(/(\d+(?:\.\d+)?)\s*(?:%|퍼센트)/g)].map((m) => parseFloat(m[1]));
function days(t: string, near: string): number[] {
  const a = [...t.matchAll(new RegExp(near + String.raw`.{0,30}?(\d+)\s*일`, "g"))].map((m) => parseInt(m[1], 10));
  const b = [...t.matchAll(new RegExp(String.raw`(\d+)\s*일\s*(이내|내|후|뒤).{0,20}?` + near, "g"))].map((m) => parseInt(m[1], 10));
  return [...a, ...b];
}

interface Rule { id: string; title: string; level: Level; find: (t: string) => Hit; why: string; ask: string }

export const RULES: Rule[] = [
  { id: "auto_renew", title: "자동 갱신", level: MID,
    find: (t) => re(/자동(으로)?\s*(갱신|연장)/, t),
    why: "해지하지 않으면 계약이 저절로 이어져요.", ask: "해지 통보는 언제까지 해야 하나요? 갱신 때 가격이 오르나요?" },
  { id: "one_sided", title: "일방적 해지·변경", level: HIGH,
    find: (t) => re(/(일방적으로|임의로|언제든(지)?|사전 통지 없이|통보 없이).{0,25}(해지|변경|종료|중단)/, t) || re(/(해지|변경|종료|중단).{0,15}(일방적|임의)/, t),
    why: "한쪽이 마음대로 계약을 끝내거나 바꿀 수 있어 보여요.", ask: "상대방도 같은 권리가 있나요? 사전 통지 기간이 있나요?" },
  { id: "penalty", title: "위약금·손해배상 예정", level: MID,
    find: (t) => re(/위약금|손해배상(액)?의 예정|지체상금/, t),
    why: "계약을 어기면 정해 둔 돈을 물어야 해요.", ask: "금액·비율이 내 책임에 비해 적당한가요? 상한이 있나요?" },
  { id: "penalty_high", title: "높은 비율의 위약금", level: HIGH,
    find: (t) => flag(/위약금|손해배상|지체상금/.test(t) && pct(t).some((p) => p >= 30)),
    why: "위약금 비율이 높아 보여요(30% 이상, 예시 기준).", ask: "이 비율의 근거는 무엇인가요? 낮출 수 있나요?" },
  { id: "unlimited", title: "무제한 책임", level: HIGH,
    find: (t) => re(/(일체의|모든)\s*(손해|책임|비용)|한도\s*없이|전액\s*배상/, t),
    why: "생긴 손해를 모두 책임질 수 있어 보여요.", ask: "책임 한도(예: 계약 금액까지)를 정할 수 있나요?" },
  { id: "ip", title: "저작권·지식재산권 귀속", level: MID,
    find: (t) => re(/(저작권|지식재산권|지적재산권|특허).{0,30}(귀속|양도|이전)|(귀속|양도).{0,20}(저작권|지식재산권)/, t),
    why: "결과물의 권리가 누구에게 가는지 정해져 있어요.", ask: "내가 만든 결과물의 권리가 모두 넘어가나요? 내가 계속 써도 되나요?" },
  { id: "confid", title: "기간 없는 비밀유지", level: MID,
    find: (t) => re(/(영구(히)?|기간의 제한 없이|무기한).{0,20}비밀|비밀.{0,30}(영구|무기한|기간의 제한 없이)/, t),
    why: "비밀을 지켜야 하는 기간이 끝없이 이어져요.", ask: "비밀유지 기간을 정할 수 있나요?" },
  { id: "noncompete", title: "경업·겸업 금지", level: MID,
    find: (t) => re(/경업|겸업\s*금지|동종\s*업종.{0,20}(금지|종사)/, t),
    why: "계약 중이나 뒤에 비슷한 일을 못 할 수 있어요.", ask: "금지 기간·범위가 너무 넓지 않나요?" },
  { id: "late_pay", title: "늦은 대금 지급", level: MID,
    find: (t) => flag(/지급|대금|결제/.test(t) && days(t, "(?:지급|결제|지불)").some((d) => d >= 60)),
    why: "돈을 받는 날이 많이 늦을 수 있어요(60일 이상, 예시 기준).", ask: "지급 기한을 줄일 수 있나요? 늦으면 이자가 있나요?" },
  { id: "disclaim", title: "책임 면제", level: MID,
    find: (t) => re(/책임을\s*지지\s*(아니|않)|면책|어떠한\s*책임도/, t),
    why: "한쪽이 책임을 지지 않는다고 적혀 있어요.", ask: "어떤 경우에도 책임이 없다는 뜻인가요? 고의·중과실은 제외되나요?" },
  { id: "vague", title: "모호한 판단 문구", level: MID,
    find: (t) => re(/(갑|을|회사|발주자|운영자)(이|가|은|는)\s*(필요하다고|적절하다고)\s*(인정|판단)|기타\s*필요한\s*경우/, t),
    why: "한쪽의 판단에 따라 달라질 수 있는 표현이에요.", ask: "기준을 구체적으로 적을 수 있나요?" },
  { id: "venue", title: "관할 법원", level: LOW,
    find: (t) => re(/관할\s*(법원|으로)/, t),
    why: "다툼이 생기면 재판할 법원이 정해져 있어요.", ask: "내가 가기 불편한 먼 곳인가요?" },
];

export const EXPECTED: Record<string, RegExp> = {
  "계약 기간": /계약\s*기간|유효\s*기간|존속\s*기간/,
  "대금(금액)": /대금|금액|보수|요금|임대료/,
  "해지": /해지|해제/,
  "분쟁 해결": /분쟁|관할|중재|준거법/,
};

export function reviewClause(c: Clause): Finding[] {
  const out: Finding[] = [];
  for (const r of RULES) {
    const h = r.find(c.text);
    if (!h) continue;
    // Python: snippet.strip()[:60] — 코드포인트 기준으로 자름
    const snippet = [...h.text.trim()].slice(0, 60).join("");
    out.push({ ruleId: r.id, clause: c.no, title: r.title, level: r.level, why: r.why, ask: r.ask, snippet, at: h.at });
  }
  return out;
}

export const missing = (text: string) => Object.keys(EXPECTED).filter((k) => !EXPECTED[k].test(text));

/* ---------- 검토 (report.py) ---------- */
const ORDER: Record<Level, number> = { 높음: 0, 중간: 1, 참고: 2 };
export const DISCLAIMER =
  "※ 법률 자문이 아닙니다. 규칙으로 문구를 찾아 쉬운 말로 알려 드리는 도구이며 놓치는 부분이 많습니다. 중요한 계약은 변호사 등 전문가에게 확인하세요.";

/** Python sorted()의 문자열 비교(코드포인트 순)와 같게 비교 */
const cmpStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function review(text: string): ReviewResult {
  const cs = split(text);
  if (!cs.length) throw new Error("계약서 내용이 비었습니다");
  const found = cs.flatMap(reviewClause);
  // 안정 정렬(Array.prototype.sort는 안정) — Python sorted와 같은 순서
  found.sort((x, y) => ORDER[x.level] - ORDER[y.level] || cmpStr(x.clause, y.clause));
  const counts = { 높음: 0, 중간: 0, 참고: 0 } as Record<Level, number>;
  found.forEach((f) => counts[f.level]++);
  return { clauses: cs, findings: found, missing: missing(text), counts, ruleVersion: RULE_VERSION };
}

export function markdown(r: ReviewResult): string {
  const o = ["# 계약서 주의 조항 점검", "", `조항 ${r.clauses.length}개 점검 — 높음 ${r.counts["높음"]} · 중간 ${r.counts["중간"]} · 참고 ${r.counts["참고"]}`, ""];
  for (const f of r.findings) o.push(`## [${f.level}] ${f.clause} ${f.title}`, `- 문구: "${f.snippet}"`, `- 쉬운 설명: ${f.why}`, `- 물어볼 것: ${f.ask}`, "");
  if (!r.findings.length) o.push("규칙에 걸린 조항이 없습니다. 그래도 안전하다는 뜻은 아닙니다.\n");
  if (r.missing.length) o.push("빠진 것처럼 보이는 내용: " + r.missing.join(", ") + "\n");
  return o.join("\n") + DISCLAIMER + "\n";
}
