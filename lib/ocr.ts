import { loadDictionary, refineWords } from "./data";
import { wordsFromBoxes, type Box } from "./layout";
import { openImage } from "./image";
import type { OcrReply, OcrRequest } from "./ocr.worker";
import type { Word } from "./types";

const PHOTO_SIDE = 2400;

let worker: Worker | undefined;
let nextId = 0;
const waiting = new Map<number, { resolve: (boxes: Box[]) => void; reject: (error: Error) => void }>();

function failAll(message: string) {
  worker?.terminate();
  worker = undefined;
  for (const { reject } of waiting.values()) reject(new Error(message));
  waiting.clear();
}

function readBoxes(image: ImageBitmap): Promise<Box[]> {
  if (!worker) {
    worker = new Worker(new URL("./ocr.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<OcrReply>) => {
      const job = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.boxes) job?.resolve(data.boxes);
      else {
        console.error(data.error);
        job?.reject(new Error("글자 인식을 시작하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요."));
      }
    };
    worker.onerror = (event) => {
      console.error(event.message);
      failAll("이 브라우저에서는 사진을 읽지 못했어요. 브라우저를 최신판으로 올리거나 컴퓨터에서 해 주세요.");
    };
  }
  const request: OcrRequest = { id: nextId++, image };
  return new Promise((resolve, reject) => {
    waiting.set(request.id, { resolve, reject });
    worker!.postMessage(request, [image]);
  });
}

async function* pdfPages(file: File): AsyncGenerator<ImageBitmap> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
  const pdf = await task.promise.catch(() => { throw new Error("이 PDF는 열 수 없어요. 사진으로 올려 주세요."); });
  try {
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: PHOTO_SIDE / Math.max(size.width, size.height) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport }).promise;
      yield await createImageBitmap(canvas);
    }
  } finally {
    await task.destroy();
  }
}

/** 사진이나 PDF의 단어를 이 기기 안에서 읽는다. 사진은 어디로도 보내지 않는다. */
export async function readWords(file: File): Promise<Word[]> {
  const words: Word[] = [];
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    for await (const page of pdfPages(file)) words.push(...wordsFromBoxes(await readBoxes(page)));
  } else {
    words.push(...wordsFromBoxes(await readBoxes(await openImage(file, PHOTO_SIDE))));
  }
  return refineWords(words, await loadDictionary(words.map((word) => word.term)));
}
