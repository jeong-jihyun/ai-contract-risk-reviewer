// Python 엔진(contractrev)과 JS 엔진(web/lib/engine.ts)이 같은 결과를 내는지 비교한다.
// 실행: cd web && node --experimental-strip-types scripts/parity.mjs
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const { review, markdown } = await import("../lib/engine.ts");
const cases = JSON.parse(readFileSync(path.join(here, "parity-cases.json"), "utf8"));

const py = `
import json,sys
sys.path.insert(0, ${JSON.stringify(root)})
from contractrev import report
out=[]
for t in json.load(sys.stdin):
    try:
        r=report.review(t)
        out.append({"clauses":[[c["no"],c["title"],c["text"]] for c in __import__("contractrev").clauses.split(t)],
          "findings":[[f["clause"],f["title"],f["level"],f["snippet"],f["why"],f["ask"]] for f in r["findings"]],
          "missing":r["missing"],"counts":r["counts"],"md":report.markdown(r)})
    except ValueError as e: out.append({"error":str(e)})
print(json.dumps(out,ensure_ascii=False))`;
const expected = JSON.parse(execFileSync("python3", ["-I", "-c", py], { input: JSON.stringify(cases) }).toString());

let fail = 0;
cases.forEach((t, i) => {
  let got;
  try {
    const r = review(t);
    got = { clauses: r.clauses.map((c) => [c.no, c.title, c.text]),
      findings: r.findings.map((f) => [f.clause, f.title, f.level, f.snippet, f.why, f.ask]),
      missing: r.missing, counts: r.counts, md: markdown(r) };
  } catch (e) { got = { error: e.message }; }
  const a = JSON.stringify(got), b = JSON.stringify(expected[i]);
  if (a !== b) { fail++; console.log(`✗ 사례 ${i + 1} 다름\n  JS: ${a.slice(0, 400)}\n  PY: ${b.slice(0, 400)}`); }
});
console.log(`${cases.length - fail}/${cases.length} 사례가 Python과 같음`);
process.exit(fail ? 1 : 0);
