import type { Back } from "./types";

const bracket = /\[([^\[\]]+)\]/g;

/** "She [went] home." → 빈칸 앞뒤의 글 조각과 정답 */
export function splitBlanks(text: string): { pieces: string[]; answers: string[] } {
  const parts = text.split(bracket);
  return {
    pieces: parts.filter((_, index) => index % 2 === 0),
    answers: parts.filter((_, index) => index % 2 === 1).map((answer) => answer.trim()),
  };
}

export const answerOf = (text: string) => splitBlanks(text).answers[0] ?? "";

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  return items.filter((item, index) => items.findIndex((other) => same(key(other), key(item))) === index);
}

/** 빈칸이 하나가 아니거나 보기가 겹치는 문항처럼, 그대로 인쇄하면 풀 수 없는 것을 뺀다. */
export function cleanBack(back: Back): Back {
  const oneBlank = (text: string) => splitBlanks(text).answers.filter(Boolean).length === 1;
  return {
    choice: back.choice
      .map((item) => ({
        ...item,
        distractors: uniqueBy(item.distractors, (word) => word)
          .filter((word) => word.trim() && !same(word, answerOf(item.sentence)))
          .slice(0, 3),
      }))
      .filter((item) => oneBlank(item.sentence) && item.distractors.length === 3),
    fill: uniqueBy(back.fill.filter((item) => oneBlank(item.sentence) && item.base.trim()), (item) => item.base),
    match: uniqueBy(back.match.filter((item) => item.term.trim() && item.definition.trim()), (item) => item.term),
    collocation: uniqueBy(back.collocation.filter((item) => oneBlank(item.phrase)), (item) => answerOf(item.phrase)),
    formation: back.formation.filter((item) => oneBlank(item.sentence) && item.base.trim()),
    passage: back.passage,
  };
}

export function countBack(back: Back): number {
  return (
    back.choice.length + back.fill.length + back.match.length + back.collocation.length +
    back.formation.length + splitBlanks(back.passage.text).answers.length
  );
}

/** 같은 시험지는 다시 열어도 보기 순서가 같아야 정답지와 맞는다. 그래서 글자에서 순서를 정한다. */
export function stableShuffle(items: string[], seed: string): string[] {
  const hash = (text: string) => {
    let value = 2166136261;
    for (const char of text) value = Math.imul(value ^ char.codePointAt(0)!, 16777619);
    value = Math.imul(value ^ (value >>> 15), 2246822507);
    return (value ^ (value >>> 13)) >>> 0;
  };
  return [...items].sort((a, b) => hash(seed + a) - hash(seed + b) || a.localeCompare(b));
}
