/**
 * 내 계약서 ↔ 표준계약서 조항 짝 맞추기 (폰 안에서만, 규칙 기반)
 * - 조항 제목·본문에서 '주제'(해지, 손해배상, 대금 …)와 낱말을 뽑아 점수를 매기고, 점수가 높은 짝부터 하나씩 묶는다.
 * - 법률 판단이 아니라 "어느 조항끼리 같이 보면 좋은지" 안내만 한다.
 */
import { split, reviewClause, type Clause, type Finding } from "./engine";

export const TOPICS: { name: string; re: RegExp }[] = [
  { name: "목적·정의", re: /목적|정의|용어/ },
  { name: "기간·갱신", re: /기간|갱신|연장|존속|유효/ },
  { name: "대금·지급", re: /대금|지급|보수|대가|금액|출연료|임금|급여|차임|보증금|수수료|정산|비용/ },
  { name: "해지·해제", re: /해지|해제|종료|중도|철회/ },
  { name: "손해배상·위약", re: /손해|배상|위약|지체상금|면책|책임/ },
  { name: "비밀유지", re: /비밀|기밀|누설|개인정보/ },
  { name: "권리·저작권", re: /저작|지식재산|특허|권리의?\s*귀속|소유권|성과물|라이선스|사용권/ },
  { name: "변경", re: /변경|수정|조정/ },
  { name: "양도·위임", re: /양도|위임|위탁|하도급|재위탁|이전/ },
  { name: "분쟁·관할", re: /분쟁|관할|중재|조정|소송|재판/ },
  { name: "의무·이행", re: /의무|이행|준수|성실|협조/ },
  { name: "보증·보험", re: /보증|보험|담보/ },
  { name: "검수·인도", re: /검수|검사|인도|납품|하자|인수/ },
  { name: "근무·업무", re: /근로시간|근무|휴게|휴일|휴가|업무|과업|용역의?\s*내용|촬영/ },
  { name: "불가항력", re: /불가항력|천재지변/ },
];

/** 제목에서 주제를 먼저 보고, 없으면 본문 앞부분에서 찾음 */
export function topicsOf(c: Clause): string[] {
  const head = `${c.title} ${c.no}`;
  const t = TOPICS.filter((x) => x.re.test(head)).map((x) => x.name);
  if (t.length) return t;
  const body = c.text.slice(0, 200);
  return TOPICS.filter((x) => x.re.test(body)).map((x) => x.name).slice(0, 2);
}

/** 조항 제목만 (예: "제6조 (계약 해지 및 손해배상)" → "계약 해지 및 손해배상") */
export function clauseName(c: Clause): string {
  const m = (c.title || c.no).match(/제\s*\d+\s*조(?:의\s*\d+)?\s*[(\[（]?\s*([^)\]）\n]*)/);
  const name = (m?.[1] || c.title || "").trim();
  return name || c.no;
}

const bigrams = (s: string) => {
  const t = s.replace(/[^가-힣a-zA-Z0-9]/g, "");
  const set = new Set<string>();
  for (let i = 0; i + 1 < t.length; i++) set.add(t.slice(i, i + 2));
  return set;
};
const jaccard = (a: Set<string>, b: Set<string>) => {
  if (!a.size || !b.size) return 0;
  let n = 0;
  for (const x of a) if (b.has(x)) n++;
  return n / (a.size + b.size - n);
};

export interface Pair { mine: Clause; std: Clause; score: number; topics: string[]; findings: Finding[] }
export interface Comparison {
  pairs: Pair[];
  onlyStd: { std: Clause; topics: string[] }[];
  onlyMine: { mine: Clause; topics: string[]; findings: Finding[] }[];
  mineCount: number;
  stdCount: number;
}

const MIN_SCORE = 0.32;

export function score(a: Clause, b: Clause, ta = topicsOf(a), tb = topicsOf(b)): number {
  const shared = ta.filter((x) => tb.includes(x)).length;
  const topic = shared ? shared / Math.max(ta.length, tb.length) : 0;
  const title = jaccard(bigrams(clauseName(a)), bigrams(clauseName(b)));
  const body = jaccard(bigrams(a.text.slice(0, 400)), bigrams(b.text.slice(0, 400)));
  return 0.5 * topic + 0.3 * title + 0.2 * Math.min(1, body * 2.5);
}

/** 서명란·별지처럼 조항이 아닌 앞뒤 덩어리는 짝 맞추기에서 뺌 */
const isClause = (c: Clause) => /제\s*\d+\s*조/.test(c.no + c.title) || /^\d+\./.test(c.title);

export function compare(mineText: string, stdText: string): Comparison {
  const mine = split(mineText).filter(isClause);
  const std = split(stdText).filter(isClause);
  const tm = mine.map(topicsOf);
  const ts = std.map(topicsOf);
  const cand: { i: number; j: number; s: number }[] = [];
  mine.forEach((a, i) => std.forEach((b, j) => {
    const s = score(a, b, tm[i], ts[j]);
    if (s >= MIN_SCORE) cand.push({ i, j, s });
  }));
  cand.sort((x, y) => y.s - x.s || x.i - y.i);
  const usedM = new Set<number>();
  const usedS = new Set<number>();
  const pairs: Pair[] = [];
  for (const c of cand) {
    if (usedM.has(c.i) || usedS.has(c.j)) continue;
    usedM.add(c.i);
    usedS.add(c.j);
    pairs.push({ mine: mine[c.i], std: std[c.j], score: c.s, topics: tm[c.i].filter((x) => ts[c.j].includes(x)), findings: reviewClause(mine[c.i]) });
  }
  pairs.sort((x, y) => mine.indexOf(x.mine) - mine.indexOf(y.mine));
  return {
    pairs,
    onlyStd: std.map((s, j) => ({ std: s, topics: ts[j] })).filter((_, j) => !usedS.has(j)),
    onlyMine: mine.map((m, i) => ({ mine: m, topics: tm[i], findings: reviewClause(m) })).filter((_, i) => !usedM.has(i)),
    mineCount: mine.length,
    stdCount: std.length,
  };
}
