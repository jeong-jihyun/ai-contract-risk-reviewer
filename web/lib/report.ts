import type { CurrentReview } from "./store";
import { SUGGEST } from "./suggest";
import { RULE_VERSION } from "./engine";

export const fmt = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** 복사·공유·메일용 보고서 글 (폰 안에서만 만듦) */
export function reportText(c: CurrentReview, withAi = true): string {
  const r = c.result;
  const o: string[] = [
    `[계약서 주의 조항 검토 보고서] ${c.title}`,
    `검토일 ${fmt(c.createdAt)} · 조항 ${r.clauses.length}개 · 높음 ${r.counts["높음"]} / 중간 ${r.counts["중간"]} / 참고 ${r.counts["참고"]}${c.side && c.side !== "모름" ? ` · 내 입장 ${c.side}` : ""}`,
    "",
  ];
  if (!r.findings.length) o.push("현재 규칙에서 발견된 항목이 없어요. 안전하다는 뜻은 아니며, 규칙에 없는 위험이 있을 수 있어요.", "");
  r.findings.forEach((f, i) => {
    o.push(`${i + 1}. [${f.level}] ${f.clause} ${f.title}${c.checked?.includes(i) ? " (확인함)" : ""}`);
    if (f.snippet) o.push(`  - 문구: "${f.snippet}"`);
    o.push(`  - 쉬운 설명: ${f.why}`, `  - 물어볼 것: ${f.ask}`);
    const ai = withAi ? c.ai?.[i] : undefined;
    if (ai) {
      o.push(`  - AI 풀이: ${ai.plain}`);
      ai.risks.forEach((x) => o.push(`  - 생길 수 있는 일: ${x}`));
      ai.rewrites.forEach((x) => o.push(`  - 고쳐 쓸 문구(AI): ${x}`));
    } else if (SUGGEST[f.ruleId]) o.push(`  - 고쳐 쓸 문구(예시): ${SUGGEST[f.ruleId]}`);
    o.push("");
  });
  if (r.missing.length) o.push(`빠진 것처럼 보이는 내용: ${r.missing.join(", ")}`, "");
  o.push(
    "※ 법률 자문이 아닙니다. 규칙으로 문구를 찾은 검토 보조 정보이며 놓치는 부분이 있을 수 있어요. 중요한 계약은 변호사 등 전문가에게 확인하세요.",
    `※ 규칙 ${RULE_VERSION} · 기준 수치(위약금 30%, 대금 60일)는 예시이며 법률 검토를 받지 않았어요.${withAi && c.ai && Object.keys(c.ai).length ? " AI 해설은 틀릴 수 있어요." : ""}`,
    "— ClearClause"
  );
  return o.join("\n");
}
