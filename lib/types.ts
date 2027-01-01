import { z } from "zod";

// 브라우저 저장소와 백업 파일이 같은 형식을 쓴다.

export const clozeSchema = z.object({
  /** 빈칸이 될 부분을 대괄호로 감싼 영어 문장. 예: "She [abandoned] the plan." */
  sentence: z.string(),
  translation: z.string(),
});

export const wordSchema = z.object({
  id: z.string(),
  term: z.string(),
  meanings: z.array(z.string()),
  pos: z.string(),
  example: z.string(),
  exampleKo: z.string(),
  /** 읽기 어려웠던 단어. 선생님이 확인하면 false가 된다. */
  uncertain: z.boolean(),
  cloze: clozeSchema.optional(),
});

export const bookSchema = z.object({
  id: z.string(),
  title: z.string(),
  createdAt: z.string(),
  confirmed: z.boolean(),
  words: z.array(wordSchema),
});

export const sheetTypes = ["meaning", "term", "mixed", "cloze"] as const;

export const questionSchema = z.object({
  kind: z.enum(["meaning", "term", "cloze"]),
  prompt: z.string(),
  hint: z.string(),
  answer: z.string(),
});

export const sheetSchema = z.object({
  id: z.string(),
  bookId: z.string(),
  title: z.string(),
  type: z.enum(sheetTypes),
  createdAt: z.string(),
  questions: z.array(questionSchema),
});

export type Cloze = z.infer<typeof clozeSchema>;
export type Word = z.infer<typeof wordSchema>;
export type Book = z.infer<typeof bookSchema>;
export type SheetType = (typeof sheetTypes)[number];
export type Question = z.infer<typeof questionSchema>;
export type Sheet = z.infer<typeof sheetSchema>;

export const sheetTypeLabel: Record<SheetType, string> = {
  meaning: "뜻 쓰기",
  term: "영단어 쓰기",
  mixed: "복합",
  cloze: "응용·예문",
};

export const levels = ["초등", "중등", "고등"] as const;
export type Level = (typeof levels)[number];
