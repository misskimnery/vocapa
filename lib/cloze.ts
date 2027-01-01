import type { Cloze, Word } from "./types";

const blank = /\[([^\[\]]+)\]/g;

function forms(word: string): string[] {
  const list = [word, `${word}s`, `${word}es`, `${word}ed`, `${word}d`, `${word}ing`];
  if (word.endsWith("e")) list.push(`${word.slice(0, -1)}ing`);
  if (word.endsWith("ie")) list.push(`${word.slice(0, -2)}ying`);
  if (word.endsWith("y")) list.push(`${word.slice(0, -1)}ies`, `${word.slice(0, -1)}ied`);
  if (/[aeiou][^aeiouwxy]$/.test(word)) {
    const doubled = word + word.at(-1);
    list.push(`${doubled}ed`, `${doubled}ing`);
  }
  return list;
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 예문에서 단어(규칙 변화형 포함)를 찾아 대괄호로 감싼다. 못 찾으면 null. */
export function markBlank(example: string, term: string): string | null {
  const words = term.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const body = words
    .map((word) => `(?:${forms(word).sort((a, b) => b.length - a.length).map(escape).join("|")})`)
    .join("\\s+");
  const pattern = new RegExp(`(?<![A-Za-z])${body}(?![A-Za-z])`, "i");
  return pattern.test(example) ? example.replace(pattern, (match) => `[${match}]`) : null;
}

export function hasBlank(sentence: string): boolean {
  return new RegExp(blank.source).test(sentence);
}

/** 저장된 빈칸 예문이 없으면 단어장에 있던 예문으로 만든다. */
export function clozeFor(word: Word): Cloze | null {
  if (word.cloze) return word.cloze;
  const sentence = markBlank(word.example, word.term);
  return sentence ? { sentence, translation: word.exampleKo } : null;
}

export function renderCloze(sentence: string, firstLetterHint: boolean) {
  const answers: string[] = [];
  const prompt = sentence.replace(blank, (_, answer: string) => {
    answers.push(answer.trim());
    return firstLetterHint ? `${answer.trim()[0]}__________` : "____________";
  });
  return { prompt, answer: answers.join(" … ") };
}
