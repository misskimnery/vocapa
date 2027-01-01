import { z } from "zod";

// 브라우저 저장소와 백업 파일이 같은 형식을 쓴다.

export const wordSchema = z.object({
  id: z.string(),
  term: z.string(),
  meanings: z.array(z.string()),
  pos: z.string(),
  example: z.string(),
  exampleKo: z.string(),
  /** 읽기 어려웠던 단어. 선생님이 확인하면 false가 된다. */
  uncertain: z.boolean(),
});

export const bookSchema = z.object({
  id: z.string(),
  title: z.string(),
  createdAt: z.string(),
  confirmed: z.boolean(),
  words: z.array(wordSchema),
});

export const sheetTypes = ["meaning", "term", "mixed"] as const;
export const levels = ["초등", "중등", "고등"] as const;

/** 앞면 문항. meaning은 영단어를 보고 뜻을, term은 뜻을 보고 영단어를 쓴다. */
export const questionSchema = z.object({
  kind: z.enum(["meaning", "term"]),
  term: z.string(),
  meaning: z.string(),
  pos: z.string(),
});

/**
 * 뒷면 응용문제. 정답 자리를 대괄호로 감싼 문장으로 저장하고, 빈칸과 정답지는 여기서 만든다.
 * 예: "She [abandoned] the plan."
 */
export const backSchema = z.object({
  choice: z.array(z.object({ sentence: z.string(), distractors: z.array(z.string()) })),
  fill: z.array(z.object({ sentence: z.string(), base: z.string() })),
  match: z.array(z.object({ term: z.string(), definition: z.string() })),
  collocation: z.array(z.object({ phrase: z.string() })),
  formation: z.array(z.object({ sentence: z.string(), base: z.string() })),
  passage: z.object({ title: z.string(), text: z.string() }),
});

export const sheetSchema = z.object({
  id: z.string(),
  bookId: z.string(),
  title: z.string(),
  type: z.enum(sheetTypes),
  level: z.enum(levels),
  createdAt: z.string(),
  questions: z.array(questionSchema),
  /** 없으면 앞면만 있는 시험지, null이면 아직 만들지 못한 뒷면 */
  back: backSchema.nullable().optional(),
});

export type Word = z.infer<typeof wordSchema>;
export type Book = z.infer<typeof bookSchema>;
export type SheetType = (typeof sheetTypes)[number];
export type Level = (typeof levels)[number];
export type Question = z.infer<typeof questionSchema>;
export type Back = z.infer<typeof backSchema>;
export type Sheet = z.infer<typeof sheetSchema>;

export const sheetTypeLabel: Record<SheetType, string> = {
  meaning: "뜻 쓰기",
  term: "영단어 쓰기",
  mixed: "복합",
};
