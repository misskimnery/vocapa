import type { Question, SheetType, Word } from "./types";

export const PASS_PERCENT = 85;
/** 앞면 한 쪽에 들어가는 최대 문항 수 */
export const FRONT_PAGE_SIZE = 90;
/** 문항이 이보다 많으면 세 단으로 나눈다. */
export const TWO_COLUMN_MAX = 60;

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
};

/** 앞면 문항. 복합은 뜻 쓰기 묶음 다음에 영단어 쓰기 묶음이 온다. */
export function buildQuestions(options: SheetOptions, random = Math.random): Question[] {
  const { type, words } = options;
  const count = Math.max(0, Math.min(options.count, words.length));
  let picked = words;
  if (count < words.length) {
    const chosen = new Set(shuffled(words, random).slice(0, count));
    picked = words.filter((word) => chosen.has(word));
  }
  if (options.shuffle) picked = shuffled(picked, random);

  const meaningCount = { meaning: count, term: 0, mixed: Math.round((count * options.meaningPercent) / 100) }[type];
  const asMeaning = new Set(shuffled(picked, random).slice(0, meaningCount));
  const toQuestion = (kind: Question["kind"]) => (word: Word): Question => ({
    kind,
    term: word.term,
    meaning: word.meanings.join(", "),
    pos: word.pos,
  });
  return [
    ...picked.filter((word) => asMeaning.has(word)).map(toQuestion("meaning")),
    ...picked.filter((word) => !asMeaning.has(word)).map(toQuestion("term")),
  ];
}
