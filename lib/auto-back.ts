import { answerOf, cleanBack, countBack } from "./back";
import { loadDictionary, type Dictionary, type Entry } from "./data";
import { shuffled } from "./sheet";
import type { Back, Level, Question } from "./types";

const COUNTS = { choice: 10, fill: 10, match: 10, formation: 8 };

const posNames: [RegExp, string][] = [
  [/^\(?(?:ad|adv|부)/i, "adverb"],
  [/^\(?(?:a|adj|형)/i, "adjective"],
  [/^\(?(?:vt?|vi|verb|동)/i, "verb"],
  [/^\(?(?:n|noun|명)/i, "noun"],
];

const stop = new Set("a an the of to or and in on for with by be is that as from one's something someone person thing tending having used very make".split(" "));
const contentWords = (text: string) => text.toLowerCase().split(/[^a-z]+/).filter((word) => word.length > 2 && !stop.has(word));
const plain = (text: string) => text.replace(/[\s~]/g, "");

type Item = { term: string; meaning: string; pos: string; entry: Entry };

/** 단어장에 적힌 뜻과 겹치는 사전 뜻. 여러 뜻 가운데 배운 뜻의 풀이를 고르는 데 쓴다. */
function senseOf({ meaning, entry }: Pick<Item, "meaning" | "entry">): [string, string, string?] | undefined {
  const meanings = meaning.split(/,\s*/).map(plain).filter(Boolean);
  const senses = entry.ko ?? [];
  const score = ([, gloss]: [string, string, string?]) =>
    Math.max(0, ...gloss.split(/,\s*/).map(plain).flatMap((known) =>
      meanings.map((mine) => (known === mine ? 3 : known.length > 1 && (mine.includes(known) || known.includes(mine)) ? 2 : 0))));
  return senses.map((sense) => ({ sense, points: score(sense) })).filter(({ points }) => points > 0)
    .sort((a, b) => b.points - a.points)[0]?.sense;
}

function definitionOf(item: Item): string | undefined {
  const { entry, pos } = item;
  const gloss = senseOf(item)?.[2] ?? "";
  const words = new Set(contentWords(gloss));
  const options = (entry.d ?? []).filter(([kind]) => !pos || kind === pos);
  // 배운 뜻과 겹치는 말이 없으면 가장 흔한 뜻만 쓴다. 드문 뜻이 나오면 학생이 풀 수 없다.
  return options
    .map(([, text, order]) => ({ text, order, points: contentWords(text).filter((word) => words.has(word)).length }))
    .filter(({ order, points }) => order === 0 || points > 0)
    .sort((a, b) => b.points - a.points || a.order - b.order)[0]?.text;
}

const beforeVerb = /\b(?:to|i|you|we|they|he|she|it|can|could|will|would|should|must|may|might|cannot|don't|didn't|doesn't|can't|won't|let's|please)$/i;
const beforeNoun = /\b(?:a|an|the|my|your|his|her|its|our|their|this|that|these|those|some|any|no|of|in|with)$/i;

/** "attempt"를 명사로 배웠는데 동사로 쓴 예문처럼 품사가 다른 문장을 거른다. */
function suitsPos(sentence: string, pos: string): boolean {
  const before = sentence.split("[")[0].trim();
  if (pos === "noun") return !beforeVerb.test(before);
  if (pos === "verb") return !beforeNoun.test(before);
  return true;
}

const lengthOf = (sentence: string) => sentence.split(" ").length;

/** 수준에 맞는 예문 하나. 앞쪽에 쉬운 문장이 있다. */
function pickSentence(sentences: string[], level: Level, random: () => number): string | undefined {
  const fitting = sentences.filter((sentence) => level !== "초등" || lengthOf(sentence) <= 10);
  const pool = (fitting.length ? fitting : sentences).slice(0, level === "고등" ? 8 : 4);
  return pool[Math.floor(random() * pool.length)];
}

const vowel = (word: string) => /^[aeiou]/i.test(word);

/** 시험지에 나온 단어의 사전만 내려받아 뒷면을 만든다. */
export async function writeBack(questions: Question[], level: Level): Promise<Back> {
  const back = makeBack(questions, level, await loadDictionary(questions.map((question) => question.term)));
  if (countBack(back) === 0) throw new Error("이 단어들이 들어간 예문을 찾지 못했어요.");
  return back;
}

/**
 * 무료 사전과 예문으로 뒷면 응용문제를 만든다. 한 단어는 되도록 한 번만 나온다.
 * 예문을 새로 쓰지 못하므로 연어와 지문 문제는 만들지 않는다.
 */
export function makeBack(questions: Question[], level: Level, dictionary: Dictionary, random: () => number = Math.random): Back {
  const items = questions.map(({ term, meaning, pos }): Item => {
    const entry = dictionary.get(term.trim().toLowerCase()) ?? {};
    const known = posNames.find(([pattern]) => pattern.test(pos.trim()))?.[1];
    return { term: term.trim(), meaning, entry, pos: known ?? senseOf({ meaning, entry })?.[0] ?? entry.ko?.[0][0] ?? "" };
  }).filter((item, index, all) => all.findIndex((other) => other.term.toLowerCase() === item.term.toLowerCase()) === index);

  const used = new Set<string>();
  const usedSentences = new Set<string>();
  const words = shuffled(items, random);
  /** 아직 쓰지 않은 단어부터 차례로 문항을 만든다. 모자라면 쓴 단어도 다시 쓴다. */
  const collect = <T,>(count: number, make: (item: Item) => T | undefined): T[] => {
    const made: T[] = [];
    for (const item of [...words.filter((w) => !used.has(w.term)), ...words.filter((w) => used.has(w.term))]) {
      if (made.length === count) break;
      const result = make(item);
      if (result === undefined) continue;
      made.push(result);
      used.add(item.term);
    }
    return made;
  };
  const fresh = (sentences: string[] = []) =>
    sentences.filter((sentence) => !usedSentences.has(sentence.replace(/[[\]]/g, "")));
  const take = (sentence: string | undefined) => {
    if (sentence) usedSentences.add(sentence.replace(/[[\]]/g, ""));
    return sentence;
  };

  // 만들 수 있는 단어가 가장 적은 유형부터 채운다.
  const formation = collect(COUNTS.formation, ({ term, entry }) => {
    const sentence = take(pickSentence(fresh(entry.f), level, random));
    return sentence ? { sentence, base: term } : undefined;
  });
  const definitions = new Set<string>();
  const match = collect(COUNTS.match, (item) => {
    const definition = definitionOf(item);
    if (!definition || definitions.has(definition)) return undefined;
    definitions.add(definition);
    return { term: item.term, definition };
  });
  const choice = collect(COUNTS.choice, ({ term, pos, entry }) => {
    // 보기는 모두 기본형이라 정답도 기본형으로 나온 문장만 쓴다.
    const sentence = pickSentence(fresh(entry.s).filter((text) => answerOf(text) === term && suitsPos(text, pos)), level, random);
    if (!sentence) return undefined;
    const article = sentence.match(/\b(an?) \[/i)?.[1].toLowerCase();
    const others = shuffled(items, random).filter((other) =>
      other.term !== term && other.pos === pos && !sentence.toLowerCase().includes(other.term.toLowerCase()) &&
      other.term.includes(" ") === term.includes(" ") && (!article || vowel(other.term) === (article === "an")));
    if (others.length < 3) return undefined;
    take(sentence);
    return { sentence, distractors: others.slice(0, 3).map((other) => other.term) };
  });
  const fill = collect(COUNTS.fill, ({ term, pos, entry }) => {
    const sentence = take(pickSentence(fresh(entry.s).filter((text) => suitsPos(text, pos)), level, random));
    return sentence ? { sentence, base: term } : undefined;
  });
  return cleanBack({ choice, fill, match, collocation: [], formation, passage: { title: "", text: "" } });
}
