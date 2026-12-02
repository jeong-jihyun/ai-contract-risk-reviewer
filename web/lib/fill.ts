/**
 * 표준계약서 '빈칸 채우기' — 서식 글에서 빈칸을 찾아 입력칸으로 바꾸고, 채운 값으로 완성본 글을 만든다.
 * 찾는 빈칸: 밑줄(____), ○○, 빈 괄호 (   ), 년·월·일·원 앞 빈칸, 낱말 사이 긴 띄어쓰기, 체크 상자 □
 */

export type Token =
  | { kind: "text"; s: string }
  | { kind: "blank"; id: number; raw: string; label: string; paren: boolean }
  | { kind: "check"; id: number };

const UNITS = "개월|만원|년|월|일|원|%|명|부|통|시|분|회|층|㎡|평|호|조|항|쪽|매|건|세|kg|톤";
// 순서 중요: 앞에서부터 먼저 맞는 것을 씀
const RE = new RegExp(
  [
    "(?<under>_{2,})",
    "(?<circle>○{2,})",
    "(?<paren>\\([ \\u3000]{2,}\\))",
    `(?<unit>[ \\u3000]{3,}(?=\\s?(?:${UNITS}|\\.)))`,
    "(?<gap>(?<=\\S)[ \\u3000]{4,}(?=\\S))",
    "(?<box>□)",
  ].join("|"),
  "g",
);

const BLANKS = /_{2,}|○{2,}|\([ \u3000]{2,}\)|[ \u3000]{3,}|□/g;
const UNIT_AFTER = new RegExp(`^\\s?(${UNITS}|\\.)`);

/** 빈칸 이름표: 같은 줄 앞 글(다른 빈칸·숫자·단위는 뺌) + 뒤에 붙은 단위. 예: "계약체결 일자 · 년", "계약금액 금" */
function labelFrom(before: string, after: string, raw = ""): string {
  // "____(이하 '출연자')" → 뒤의 이름이 더 정확함
  const alias = after.match(/^\s?\(이하\s*([^)]{1,14})\)/);
  if (alias) return alias[1].replace(/[‘’'"“”]/g, "").trim();
  if (raw.startsWith("○")) return `○○${(after.split("\n")[0] || "").slice(0, 7)}`.trim();
  let line = (before.split("\n").pop() || "").replace(BLANKS, " ");
  const isDate = /^\s?(년|월|일|\.)/.test(after);
  if (isDate) line = line.replace(/\d+/g, " ").replace(/(^|\s)(년|월|일)(?=\s|$)/g, " ").replace(/[.~:：]/g, " ");
  // 날짜·숫자 조각과 끝의 기호를 걷어 내고 마지막 낱말 몇 개만
  let ctx = line.replace(/(\d+|년|월|일|[.~·:：\-–(（\[,₩￦])+\s*$/g, "").replace(/\s+/g, " ").trim();
  ctx = ctx.replace(/^[\s·*※■□○●\-\d.)]+/, "");
  if (ctx.length > 12) ctx = "…" + ctx.slice(-12).replace(/^\S*\s/, "");
  const u = after.match(UNIT_AFTER)?.[1];
  const unit = u === "." ? "날짜" : u;
  if (ctx && unit) return `${ctx} · ${unit}`;
  if (ctx) return ctx;
  if (unit) return unit;
  const next = (after.split("\n")[0] || "").replace(/^[\s.·:]+/, "").replace(BLANKS, " ").slice(0, 10).trim();
  return next ? `${next} 앞` : "빈칸";
}

export function tokenize(text: string): Token[] {
  const t = text.replace(/\r/g, "");
  const out: Token[] = [];
  let last = 0;
  let id = 0;
  for (const m of t.matchAll(RE)) {
    const at = m.index!;
    if (at > last) out.push({ kind: "text", s: t.slice(last, at) });
    const g = m.groups!;
    if (g.box) out.push({ kind: "check", id: id++ });
    else out.push({ kind: "blank", id: id++, raw: m[0], label: labelFrom(t.slice(Math.max(0, at - 40), at), t.slice(at + m[0].length, at + m[0].length + 20), m[0]), paren: !!g.paren });
    last = at + m[0].length;
  }
  if (last < t.length) out.push({ kind: "text", s: t.slice(last) });
  // "    .    .    ." 날짜 칸은 줄 안에서 순서대로 년·월·일
  let n = 0;
  for (const k of out) {
    if (k.kind === "text") { if (/[\n~]/.test(k.s)) n = 0; continue; }
    if (k.kind === "blank" && /(^|· )날짜$/.test(k.label)) { k.label = k.label.replace(/날짜$/, ["년", "월", "일"][n % 3]); n++; }
  }
  return out;
}

/** 날짜 칸(… · 년/월/일)이면 단위만 짧게 */
export const shortLabel = (label: string) => (label.match(/(?:^|· )(년|월|일)$/)?.[1]) || label;

export interface FillState { values: Record<number, string>; checks: Record<number, boolean> }

/** 채운 값으로 완성본 글. 비운 칸은 원래 모양(밑줄·빈칸) 그대로 둔다 */
export function assemble(tokens: Token[], st: FillState): string {
  return tokens
    .map((k) => {
      if (k.kind === "text") return k.s;
      if (k.kind === "check") return st.checks[k.id] ? "■" : "□";
      const v = (st.values[k.id] || "").trim();
      if (!v) return k.raw;
      if (k.paren) return `(${v})`;
      // 띄어쓰기로 된 빈칸은 앞뒤 한 칸을 남겨 낱말이 붙지 않게
      return /^[ 　]/.test(k.raw) ? ` ${v} ` : v;
    })
    .join("");
}

export const blankCount = (tokens: Token[]) => tokens.filter((k) => k.kind === "blank").length;
export const filledCount = (tokens: Token[], st: FillState) => tokens.filter((k) => k.kind === "blank" && (st.values[k.id] || "").trim()).length;
