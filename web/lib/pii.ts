/** 계약서 글에서 개인정보처럼 보이는 부분을 찾고 가린다. 폰 안에서만 실행. */
export interface PiiKind { id: string; label: string; re: RegExp }

export const PII: PiiKind[] = [
  { id: "rrn", label: "주민등록번호", re: /(?<!\d)\d{6}\s?-\s?[1-8]\d{6}(?!\d)/g },
  { id: "mobile", label: "휴대전화", re: /(?<!\d)01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}(?!\d)/g },
  { id: "phone", label: "전화번호", re: /(?<!\d)0(?:2|[3-6][1-5]|70)[-)\s.]\d{3,4}[-\s.]\d{4}(?!\d)/g },
  { id: "biz", label: "사업자등록번호", re: /(?<![\d-])\d{3}-\d{2}-\d{5}(?![\d-])/g },
  { id: "email", label: "이메일", re: /[\w.+-]+@[\w-]+\.[\w.-]+/g },
  // 계좌: 숫자 묶음 3~4개를 '-'로 이은 10~16자리. 날짜(2026-12-02)나 위 번호와는 겹치지 않게 뒤에서 거른다.
  { id: "account", label: "계좌번호", re: /(?<![\d-])\d{2,6}-\d{2,6}-\d{2,8}(?:-\d{1,4})?(?![\d-])/g },
];

const digits = (s: string) => s.replace(/\D/g, "").length;
const isDate = (s: string) => /^(19|20)\d{2}-\d{1,2}-\d{1,2}$/.test(s);

export interface PiiHit { kind: string; label: string; text: string; index: number }

export function findPii(text: string): PiiHit[] {
  const hits: PiiHit[] = [];
  const taken: [number, number][] = [];
  for (const k of PII) {
    for (const m of text.matchAll(k.re)) {
      const s = m.index!, e = s + m[0].length;
      if (taken.some(([a, b]) => s < b && e > a)) continue;
      if (k.id === "account") {
        const n = digits(m[0]);
        if (n < 10 || n > 16 || isDate(m[0])) continue;
      }
      taken.push([s, e]);
      hits.push({ kind: k.id, label: k.label, text: m[0], index: s });
    }
  }
  return hits.sort((a, b) => a.index - b.index);
}

/** 숫자·글자를 ●로 바꾸고 '-'·'@'·'.' 같은 모양은 남긴다 (조항 구조가 깨지지 않게) */
export function maskPii(text: string): { text: string; count: number } {
  const hits = findPii(text);
  let out = text;
  for (const h of [...hits].reverse()) {
    const masked = h.text.replace(/[0-9A-Za-z가-힣_+]/g, "●");
    out = out.slice(0, h.index) + masked + out.slice(h.index + h.text.length);
  }
  return { text: out, count: hits.length };
}

export function summarize(hits: PiiHit[]): string {
  const c = new Map<string, number>();
  hits.forEach((h) => c.set(h.label, (c.get(h.label) || 0) + 1));
  return [...c].map(([k, v]) => `${k} ${v}`).join(" · ");
}
