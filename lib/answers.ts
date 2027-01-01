import { z } from "zod";
import { cleanBack, countBack } from "./back";
import { extractSchema } from "./prompts";
import type { Back, Word } from "./types";
import { makeWord, splitMeanings } from "./words";

export type Extracted = z.infer<typeof extractSchema>;

export function toWords({ words }: Extracted): Word[] {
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

export function usableBack(raw: Back): Back {
  const back = cleanBack(raw);
  if (countBack(back) === 0) throw new Error("쓸 수 있는 응용문제가 없어요. 다시 만들어 주세요.");
  return back;
}

// 채팅 답변은 형식이 보장되지 않으므로, 빠져도 되는 칸은 채워서 읽는다.
const text = z.string().nullish().transform((value) => value ?? "");
const list = <T extends z.ZodType>(item: T) =>
  z.array(z.unknown()).nullish().transform((items) =>
    (items ?? []).flatMap((value) => {
      const result = item.safeParse(value);
      return result.success ? [result.data] : [];
    }),
  );

const chatWords = z.object({
  words: z.array(
    z.object({
      term: text,
      meanings: z.union([z.array(z.string()), z.string().transform((value) => [value])]).nullish().transform((value) => value ?? []),
      pos: text,
      example: text,
      example_ko: text,
      uncertain: z.boolean().nullish().transform((value) => value ?? false),
    }),
  ),
});

const sentence = z.string();
const chatBack = z.object({
  choice: list(z.object({ sentence, distractors: z.array(z.string()) })),
  fill: list(z.object({ sentence, base: z.string() })),
  match: list(z.object({ term: z.string(), definition: z.string() })),
  collocation: list(z.object({ phrase: z.string() })),
  formation: list(z.object({ sentence, base: z.string() })),
  passage: z.object({ title: text, text }).nullish().transform((value) => value ?? { title: "", text: "" }),
});

/** 앞뒤에 설명이나 코드 블록 표시가 붙어 있어도 JSON 부분만 꺼낸다. */
function readJson(answer: string): unknown {
  const start = answer.indexOf("{");
  if (start < 0) throw new Error("Claude 답변이 아니에요. 답변 전체를 복사해 붙여 넣어 주세요.");
  const end = answer.lastIndexOf("}");
  try {
    return JSON.parse(answer.slice(start, end + 1));
  } catch {
    throw new Error("답변이 중간에 잘렸거나 일부만 복사됐어요. 답변 전체를 다시 복사해 주세요.");
  }
}

export function wordsFromAnswer(answer: string): Word[] {
  const result = chatWords.safeParse(readJson(answer));
  if (!result.success) throw new Error("단어 목록이 들어 있는 답변이 아니에요.");
  if (result.data.words.length === 0) throw new Error("답변에 단어가 없어요.");
  return toWords(result.data);
}

export function backFromAnswer(answer: string): Back {
  const result = chatBack.safeParse(readJson(answer));
  if (!result.success) throw new Error("응용문제가 들어 있는 답변이 아니에요.");
  return usableBack(result.data);
}
