/**
 * 표준계약서 등 법령·행정규칙의 별표·서식 검색 (법제처 국가법령정보 공동활용 OPEN API)
 * - 법령 별표서식: lawSearch.do?target=licbyl / 행정규칙 별표서식: target=admbyl
 * - 환경변수 LAW_OC: open.law.go.kr 에서 OPEN API 신청한 아이디(이메일 @ 앞부분)
 * - 응답에서 OC가 들어간 링크는 지우고, 내려받기 링크(flDownload 등)만 돌려준다.
 */
export const runtime = "nodejs";
export const revalidate = 0;

const BASE = "https://www.law.go.kr";

function json(status: number, body: object, cache = false) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": cache ? "public, s-maxage=86400, stale-while-revalidate=604800" : "no-store" },
  });
}

type Row = Record<string, unknown>;
export interface FormItem {
  source: "법령" | "행정규칙";
  name: string;      // 별표·서식 이름
  law: string;       // 소속 법령·행정규칙 이름
  org: string;       // 소관부처
  kind: string;      // 별표 / 서식 / 별지 ...
  date: string;      // 공포·발령일자
  hwp?: string;      // 한글 파일
  pdf?: string;      // PDF 파일
  view?: string;     // 법제처 화면(OC 없는 주소)
}

/** 응답 JSON 안에서 객체 배열(목록)을 찾아낸다 (키 이름이 바뀌어도 견디게) */
function findRows(v: unknown): Row[] {
  if (Array.isArray(v)) return v.every((x) => x && typeof x === "object") ? (v as Row[]) : [];
  if (v && typeof v === "object") {
    for (const k of Object.keys(v as Row)) {
      const r = findRows((v as Row)[k]);
      if (r.length) return r;
    }
    // 결과가 1건이면 배열이 아니라 객체로 오기도 함
    const o = v as Row;
    if (Object.keys(o).some((k) => k.includes("별표") || k.includes("서식"))) return [o];
  }
  return [];
}
const pick = (r: Row, ...keys: string[]) => {
  for (const k of keys) {
    const hit = Object.keys(r).find((x) => x === k || x.replace(/\s/g, "") === k);
    if (hit && r[hit] != null && String(r[hit]).trim()) return String(r[hit]).trim();
  }
  return "";
};
function cleanLink(u: string): string | undefined {
  if (!u) return undefined;
  const abs = u.startsWith("http") ? u : BASE + (u.startsWith("/") ? "" : "/") + u;
  try {
    const url = new URL(abs.replace(/^http:/, "https:"));
    // 내려받기(/LSW/) 링크에는 아이디가 필요 없고, 본문 보기(/DRF/) 링크는 아이디가 있어야 열림
    if (!url.pathname.startsWith("/DRF/")) url.searchParams.delete("OC");
    return url.toString();
  } catch {
    return undefined;
  }
}

const SITE = "https://ai-contract-risk-reviewer.vercel.app";
// 법제처는 신청서에 등록한 도메인을 referer로 확인한다 (Vercel 서버 IP는 매번 달라짐)
const LAW_HEADERS = { accept: "application/json", referer: SITE + "/", origin: SITE };
const stripTags = (v?: string) => (v ?? "").replace(/<[^>]*>/g, "").trim();

async function search(target: "licbyl" | "admbyl", oc: string, q: string, page: number): Promise<{ items: FormItem[]; total: number }> {
  const url = `${BASE}/DRF/lawSearch.do?OC=${encodeURIComponent(oc)}&target=${target}&type=JSON&search=1&display=30&page=${page}&query=${encodeURIComponent(q)}`;
  const r = await fetch(url, { headers: LAW_HEADERS, cache: "no-store" });
  const text = await r.text();
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new Error(text.includes("인증") || text.includes("OC") ? "AUTH" : "BAD_RESPONSE"); }
  const totalRaw = JSON.stringify(data).match(/"totalCnt"\s*:\s*"?(\d+)/);
  const items = findRows(data).map((row): FormItem => ({
    source: target === "licbyl" ? "법령" : "행정규칙",
    name: stripTags(pick(row, "별표명", "별표서식명", "서식명")),
    law: pick(row, "관련법령명", "법령명", "관련행정규칙명", "행정규칙명"),
    org: pick(row, "소관부처명", "소관부처"),
    kind: pick(row, "별표종류"),
    date: pick(row, "공포일자", "발령일자"),
    hwp: cleanLink(pick(row, "별표서식파일링크", "별표서식 파일링크")),
    pdf: cleanLink(pick(row, "별표서식PDF파일링크", "별표서식 PDF파일링크")),
    view: cleanLink(pick(row, "별표법령상세링크", "별표행정규칙상세링크", "별표상세링크")),
  })).filter((x) => x.name);
  return { items, total: totalRaw ? Number(totalRaw[1]) : items.length };
}

export async function GET(req: Request) {
  const oc = process.env.LAW_OC;
  const sp = new URL(req.url).searchParams;
  if (sp.get("status") === "1") return json(200, { ready: !!oc });
  // ?debug=1 : 법제처 응답 앞부분 확인용 (OC는 가림)
  if (oc && sp.get("debug") === "1") {
    const t = sp.get("target") === "admbyl" ? "admbyl" : "licbyl";
    const r = await fetch(`${BASE}/DRF/lawSearch.do?OC=${encodeURIComponent(oc)}&target=${t}&type=JSON&search=1&display=2&query=${encodeURIComponent(sp.get("q") || "임대차")}`, { cache: "no-store", headers: LAW_HEADERS }).catch(() => null);
    const raw = r ? (await r.text()).replace(new RegExp(oc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"), "***").slice(0, 1500) : "fetch failed";
    return json(200, { status: r?.status ?? 0, raw });
  }
  // ?check=검색어1|검색어2 : 분야별 목록 점검용 — 검색어마다 계약서 수와 앞 3개 이름만
  if (oc && sp.get("check")) {
    const qs = sp.get("check")!.split("|").map((x) => x.trim()).filter(Boolean).slice(0, 12);
    const out = await Promise.all(qs.map(async (q) => {
      const r = await Promise.allSettled([search("licbyl", oc, q, 1), search("admbyl", oc, q, 1)]);
      const items = r.flatMap((x) => (x.status === "fulfilled" ? x.value.items : []));
      const c = items.filter((x) => /계약/.test(x.name));
      return { q, contracts: c.length, all: items.length, top: c.slice(0, 3).map((x) => x.name) };
    }));
    return json(200, out);
  }
  if (!oc) return json(503, { code: "NO_OC", message: "법제처 검색이 아직 설정되지 않았어요. 아래 자주 쓰는 표준계약서 목록을 이용해 주세요." });
  const q = (sp.get("q") || "").trim().slice(0, 40);
  if (!q) return json(400, { code: "NO_QUERY", message: "찾을 이름을 적어 주세요. 예: 임대차, 근로, 하도급" });
  const page = Math.max(1, Math.min(10, Number(sp.get("page") || 1)));
  const which = sp.get("source") || "all";
  try {
    const jobs = [] as Promise<{ items: FormItem[]; total: number }>[];
    if (which !== "admrul") jobs.push(search("licbyl", oc, q, page));
    if (which !== "law") jobs.push(search("admbyl", oc, q, page));
    const res = await Promise.allSettled(jobs);
    const ok = res.filter((x): x is PromiseFulfilledResult<{ items: FormItem[]; total: number }> => x.status === "fulfilled").map((x) => x.value);
    if (!ok.length) {
      const reason = (res[0] as PromiseRejectedResult).reason?.message;
      return json(502, { code: reason === "AUTH" ? "AUTH" : "UPSTREAM", message: reason === "AUTH" ? "법제처 OPEN API 인증(OC)이 아직 승인되지 않았거나 맞지 않아요." : "법제처 서버에서 답을 받지 못했어요. 잠시 후 다시 시도해 주세요." });
    }
    const items = ok.flatMap((x) => x.items);
    // '계약서'가 이름에 들어간 것을 먼저
    const isC = (n: string) => /계약서|약정서|협약서/.test(n) && !/신고|통보|통지서|보고서|신청서|요청서|요구서|증명서|필증|확인서|권유서|대장|명세서|목록/.test(n);
    items.sort((a, b) => Number(isC(b.name)) - Number(isC(a.name)) || b.date.localeCompare(a.date));
    return json(200, { items, total: ok.reduce((s, x) => s + x.total, 0), page }, true);
  } catch {
    return json(502, { code: "UPSTREAM", message: "법제처 서버에 연결하지 못했어요." });
  }
}
