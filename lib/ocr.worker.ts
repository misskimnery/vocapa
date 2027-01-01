import * as ort from "onnxruntime-web";
import { PaddleOcrService } from "ppu-paddle-ocr/web";
import type { Box } from "./layout";

export type OcrRequest = { id: number; image: ImageBitmap };
export type OcrReply = { id: number; boxes?: Box[]; error?: string };

ort.env.wasm.wasmPaths = { wasm: "/ocr/ort-wasm-simd-threaded.wasm" };

let service: Promise<PaddleOcrService> | undefined;

async function start() {
  const created = new PaddleOcrService({
    processing: { engine: "canvas-native" },
    session: { executionProviders: ["wasm"] },
    model: { detection: "/ocr/det.ort", recognition: "/ocr/rec.onnx", charactersDictionary: "/ocr/dict.txt" },
  });
  await created.initialize();
  return created;
}

function draw(image: ImageBitmap, turned: boolean): OffscreenCanvas {
  const canvas = new OffscreenCanvas(turned ? image.height : image.width, turned ? image.width : image.height);
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  if (turned) {
    context.translate(canvas.width, 0);
    context.rotate(Math.PI / 2);
  }
  context.drawImage(image, 0, 0);
  return canvas;
}

async function read(image: ImageBitmap): Promise<Box[]> {
  service ??= start();
  const ocr = await service.catch((failure) => { service = undefined; throw failure; });
  const recognize = async (turned: boolean) => {
    const { results } = await ocr.recognize(draw(image, turned) as never, { flatten: true, strategy: "per-box", noCache: true });
    return results.map(({ text, confidence, box }): Box => ({ text, confidence, ...box }));
  };
  const boxes = await recognize(false);
  // 글자 상자가 대부분 세로로 길면 사진이 누워 있는 것이다.
  const upright = boxes.filter((box) => box.width >= box.height).length;
  if (boxes.length < 6 || upright > boxes.length / 2) return boxes;
  const turned = await recognize(true);
  const score = (list: Box[]) => list.reduce((sum, box) => sum + box.confidence * box.text.length, 0);
  return score(turned) > score(boxes) ? turned : boxes;
}

// 한 장씩 차례로 읽어야 휴대폰에서 메모리가 넘치지 않는다.
let queue = Promise.resolve();
addEventListener("message", ({ data }: MessageEvent<OcrRequest>) => {
  queue = queue.then(async () => {
    const reply: OcrReply = { id: data.id };
    try {
      reply.boxes = await read(data.image);
    } catch (failure) {
      reply.error = failure instanceof Error ? failure.message : String(failure);
    }
    data.image.close();
    postMessage(reply);
  });
});
