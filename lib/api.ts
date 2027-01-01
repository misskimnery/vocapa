import { cleanBack, countBack } from "./back";
import { MAX_UPLOAD_BYTES } from "./limits";
import { getPasscode } from "./store";
import type { Back, Level, Question, Word } from "./types";
import { makeWord, splitMeanings } from "./words";

export type AiStatus = { ready: boolean; missing: "key" | "passcode" | null; needsPasscode: boolean };

export async function getAiStatus(): Promise<AiStatus> {
  const response = await fetch("/api/status");
  if (!response.ok) throw new Error("서버에 연결하지 못했어요.");
  return response.json();
}

async function post<T>(url: string, body: BodyInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      body,
      headers: { "x-passcode": encodeURIComponent(getPasscode()) },
    });
  } catch {
    throw new Error("인터넷 연결을 확인해 주세요.");
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    throw new Error(result?.error ?? "서버가 응답하지 않아요. 잠시 뒤 다시 시도해 주세요.");
  }
  return result as T;
}

/** 휴대폰 사진은 용량이 커서, 글자가 읽히는 크기로 줄여 보낸다. */
async function shrinkImage(file: File): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("이 사진 형식은 열 수 없어요. JPG나 PNG로 저장해 다시 올려 주세요.");
  }
  const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
  if (!blob) throw new Error("사진을 처리하지 못했어요.");
  return new File([blob], "page.jpg", { type: "image/jpeg" });
}

type ExtractedWord = {
  term: string; meanings: string[]; pos: string; example: string; example_ko: string; uncertain: boolean;
};

export async function extractFromFile(file: File): Promise<Word[]> {
  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  if (isPdf && file.size > MAX_UPLOAD_BYTES) {
    throw new Error("PDF는 4MB까지 올릴 수 있어요. 필요한 쪽만 저장하거나 사진으로 올려 주세요.");
  }
  const form = new FormData();
  form.set("file", isPdf ? new File([file], "book.pdf", { type: "application/pdf" }) : await shrinkImage(file));
  const { words } = await post<{ words: ExtractedWord[] }>("/api/extract", form);
  return words.map(({ example_ko, ...word }) => {
    const meanings = word.meanings.flatMap(splitMeanings);
    return makeWord({
      ...word,
      meanings,
      exampleKo: example_ko,
      uncertain: word.uncertain || !word.term.trim() || meanings.length === 0,
    });
  });
}

/** 시험지에 나온 단어로 뒷면 응용문제를 만든다. 쓸 수 없는 문항은 빼고 돌려준다. */
export async function generateBack(questions: Question[], level: Level): Promise<Back> {
  const words = questions.map(({ term, meaning, pos }) => ({ term, meaning, pos }));
  const back = cleanBack(await post<Back>("/api/back", JSON.stringify({ level, words })));
  if (countBack(back) === 0) throw new Error("응용문제를 만들지 못했어요. 다시 시도해 주세요.");
  return back;
}
