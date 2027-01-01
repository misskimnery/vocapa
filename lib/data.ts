import { makeWord } from "./words";
import type { Word } from "./types";

/** scripts/build-data.mjs가 만든 사전 항목 */
export type Entry = {
  /** [품사, 한국어 뜻, 영어 설명] */
  ko?: [string, string, string?][];
  /** 단어 자리를 대괄호로 표시한 예문 */
  s?: string[];
  /** [품사, 영영풀이, 흔한 뜻부터 매긴 순서] */
  d?: [string, string, number][];
  /** 파생어 자리를 대괄호로 표시한 예문 */
  f?: string[];
  /** 자주 쓰는 순위 */
  r?: number;
};
export type Dictionary = Map<string, Entry>;

const shards = new Map<string, Promise<Record<string, Entry>>>();

function loadShard(letter: string): Promise<Record<string, Entry>> {
  let shard = shards.get(letter);
  if (!shard) {
    shard = fetch(`/data/${letter}.json`).then((response) => {
      if (!response.ok) throw new Error("사전 자료를 내려받지 못했어요. 인터넷 연결을 확인해 주세요.");
      return response.json();
    });
    shard.catch(() => shards.delete(letter));
    shards.set(letter, shard);
  }
  return shard;
}

/** 단어들의 첫 글자에 해당하는 사전만 내려받는다. */
export async function loadDictionary(terms: string[]): Promise<Dictionary> {
  const letters = new Set(terms.map((term) => term.trim().toLowerCase()[0]).filter((letter) => /[a-z]/.test(letter ?? "")));
  const loaded = await Promise.all([...letters].map(loadShard));
  return new Map(loaded.flatMap((shard) => Object.entries(shard)));
}

const baseForms = (word: string) => [
  word,
  ...(word.endsWith("s") ? [word.slice(0, -1), word.replace(/es$/, ""), word.replace(/ies$/, "y")] : []),
  ...(word.endsWith("ed") ? [word.slice(0, -1), word.slice(0, -2), word.replace(/ied$/, "y"), word.slice(0, -3)] : []),
  ...(word.endsWith("ing") ? [word.slice(0, -3), word.replace(/ing$/, "e"), word.slice(0, -4)] : []),
  ...(word.endsWith("ly") ? [word.slice(0, -2)] : []),
];

/** 한 글자를 빼거나 넣거나 바꾸면 같아지는지 */
export function oneLetterApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a.at(-1 - end) === b.at(-1 - end)) end++;
  return Math.max(a.length, b.length) - start - end <= 1;
}

const plain = (text: string) => text.replace(/[\s~]/g, "");
const glossesOf = (entry?: Entry) => (entry?.ko ?? []).flatMap(([, gloss]) => gloss.split(/,\s*/));

/** 글자 인식 결과를 사전과 견주어 띄어쓰기와 철자를 바로잡고, 사전에 없는 단어는 확인하도록 표시한다. */
export function refineWords(words: Word[], dictionary: Dictionary): Word[] {
  const known = (word: string) => baseForms(word).some((form) => dictionary.has(form));
  return words.map((word) => {
    if (!word.term) return word;
    let term = word.term;
    let uncertain = word.uncertain;
    const lower = term.toLowerCase();
    const first = lower.split(/[\s-]/)[0];
    if (known(lower)) {
      // "Abandon"은 소문자로 바꾸고 "TV"처럼 모두 대문자인 것은 그대로 둔다.
      if (/^[A-Z][a-z' -]*$/.test(term) && dictionary.get(lower)?.ko) term = lower;
    } else if (/[\s]/.test(lower) && known(lower.replace(/\s/g, ""))) {
      term = lower.replace(/\s/g, "");
    } else if (!/\s/.test(lower) || !known(first.replace(/[^a-z']/g, ""))) {
      const meanings = word.meanings.map(plain);
      const close = [...dictionary.keys()].filter((candidate) => oneLetterApart(candidate, lower));
      const match = close.find((candidate) => glossesOf(dictionary.get(candidate)).some((gloss) => meanings.includes(plain(gloss))));
      // 뜻까지 맞거나, 비슷한 단어가 하나뿐일 때만 고친다.
      if (match) term = match;
      else if (close.length === 1 && dictionary.get(close[0])?.ko) term = close[0];
      uncertain = true;
    }
    // 사전에 같은 뜻이 있으면 그 띄어쓰기를 따른다.
    const glosses = new Map(glossesOf(dictionary.get(term.toLowerCase())).map((gloss) => [plain(gloss), gloss]));
    const meanings = word.meanings.map((meaning) => (meaning.includes("~") ? meaning : glosses.get(plain(meaning)) ?? meaning));
    // "공동체"가 "공체"로 읽힌 것처럼 사전 뜻에서 가운데 한 글자가 빠진 경우
    if (meanings.some((meaning) => {
      const mine = plain(meaning);
      return !glosses.has(mine) && [...glosses.keys()].some((gloss) =>
        gloss.length > mine.length && gloss.length >= 3 && oneLetterApart(gloss, mine) &&
        !gloss.startsWith(mine) && !gloss.endsWith(mine));
    })) uncertain = true;
    return { ...makeWord(word), id: word.id, term, meanings, uncertain };
  });
}
