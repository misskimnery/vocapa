// 사진 글자 인식에 쓰는 모델과 실행 파일을 사이트에서 직접 내려받을 수 있게 public/ocr에 복사한다.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const modules = new URL("../node_modules/", import.meta.url);
const out = new URL("../public/ocr/", import.meta.url);
mkdirSync(out, { recursive: true });

const recognizer = new URL("@deepailab/ocr-recognizer-ko/korean_PP-OCRv5_rec_mobile.onnx", modules);
copyFileSync(new URL("pdfmarkdown-ppocrv5-models/detection/PP-OCRv5_mobile_det_infer.ort", modules), new URL("det.ort", out));
copyFileSync(recognizer, new URL("rec.onnx", out));
for (const name of ["ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"]) {
  copyFileSync(new URL(`onnxruntime-web/dist/${name}`, modules), new URL(name, out));
}

// 글자표는 인식 모델 안에 "character"라는 이름으로 들어 있다.
const model = readFileSync(recognizer);
const key = model.lastIndexOf(Buffer.from("\x0a\x09character\x12", "latin1"));
if (key < 0) throw new Error("인식 모델에서 글자표를 찾지 못했습니다.");
let at = key + 12;
let length = 0;
for (let shift = 0; ; shift += 7) {
  const byte = model[at++];
  length |= (byte & 127) << shift;
  if (byte < 128) break;
}
writeFileSync(new URL("dict.txt", out), model.subarray(at, at + length));
