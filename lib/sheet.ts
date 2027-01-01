import { clozeFor, hasBlank, renderCloze } from "./cloze";
import type { Question, SheetType, Word } from "./types";

export const PASS_PERCENT = 85;

/** 통과에 필요한 최소 정답 수. 소수 오차가 없도록 정수로 계산한다. */
export function passCount(total: number): number {
  return Math.floor((total * PASS_PERCENT + 99) / 100);
}

export function shuffled<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export type SheetOptions = {
  type: SheetType;
  words: Word[];
  /** 문항 수. 단어보다 적으면 그만큼만 무작위로 고른다. */
  count: number;
  shuffle: boolean;
  /** 복합 시험지에서 뜻 쓰기 문항의 비율(0~100) */
  meaningPercent: number;
  firstLetterHint: boolean;
};

const meaningQuestion = (word: Word): Question => ({
  kind: "meaning",
  prompt: word.term,
  hint: word.pos,
  answer: word.meanings.join(", "),
});

const termQuestion = (word: Word): Question => ({
  kind: "term",
  prompt: word.meanings.join(", "),
  hint: word.pos,
  answer: word.term,
});

/** 응용·예문 시험지에 넣을 수 없는 단어 */
export function wordsWithoutCloze(words: Word[]): Word[] {
  return words.filter((word) => !hasBlank(clozeFor(word)?.sentence ?? ""));
}

export function buildQuestions(options: SheetOptions, random = Math.random): Question[] {
  const { type, words, shuffle } = options;
  const count = Math.max(0, Math.min(options.count, words.length));
  let picked = words;
  if (count < words.length) {
    const chosen = new Set(shuffled(words, random).slice(0, count));
    picked = words.filter((word) => chosen.has(word));
  }
  if (shuffle) picked = shuffled(picked, random);

  if (type === "meaning") return picked.map(meaningQuestion);
  if (type === "term") return picked.map(termQuestion);
  if (type === "mixed") {
    const meaningCount = Math.round((picked.length * options.meaningPercent) / 100);
    const asMeaning = new Set(shuffled(picked, random).slice(0, meaningCount));
    return picked.map((word) => (asMeaning.has(word) ? meaningQuestion(word) : termQuestion(word)));
  }
  return picked.map((word) => {
    const cloze = clozeFor(word);
    if (!cloze || !hasBlank(cloze.sentence)) throw new Error(`예문이 없는 단어: ${word.term}`);
    const { prompt, answer } = renderCloze(cloze.sentence, options.firstLetterHint);
    return { kind: "cloze", prompt, hint: cloze.translation, answer };
  });
}
