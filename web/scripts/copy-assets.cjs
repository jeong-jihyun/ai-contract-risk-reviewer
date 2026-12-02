// 설치 후 pdf.js 워커와 글자 인식(Tesseract) 파일을 public/ 으로 복사한다.
// 외부 CDN 없이 이 앱 주소에서만 내려받게 하려는 것.
const fs = require("fs"), path = require("path");
const nm = (...p) => path.join(__dirname, "..", "node_modules", ...p);
const pub = (...p) => path.join(__dirname, "..", "public", ...p);
fs.mkdirSync(pub("tess", "lang"), { recursive: true });
const copy = (a, b) => fs.copyFileSync(a, b);
copy(nm("pdfjs-dist", "build", "pdf.worker.min.mjs"), pub("pdf.worker.min.mjs"));
copy(nm("tesseract.js", "dist", "worker.min.js"), pub("tess", "worker.min.js"));
for (const f of fs.readdirSync(nm("tesseract.js-core")))
  if (/^tesseract-core(-simd|-relaxedsimd)?-lstm\.wasm\.js$/.test(f)) copy(nm("tesseract.js-core", f), pub("tess", f));
for (const l of ["kor", "eng"])
  copy(nm("@tesseract.js-data", l, "4.0.0_best_int", `${l}.traineddata.gz`), pub("tess", "lang", `${l}.traineddata.gz`));
console.log("assets copied");
