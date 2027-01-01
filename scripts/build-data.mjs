// 무료 사전·예문 자료를 단어의 첫 글자별 작은 파일(public/data/a.json …)로 미리 정리한다.
// 글자 인식 결과 확인과 뒷면 응용문제에 쓴다. 출처와 라이선스는 README에 적어 두었다.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const modules = new URL("../node_modules/", import.meta.url);
const out = new URL("../public/data/", import.meta.url);
const text = (path) => readFileSync(new URL(path, modules), "utf8");
const json = (path) => JSON.parse(text(path));

const SENTENCES_PER_WORD = 8;
const rank = new Map(json("@langle/en/freq.json").map((word, index) => [word, index]));
const rankOf = (word) => rank.get(word) ?? 40000;
const lemmaTable = json("@langle/en/lemmas.json");
const lemmas = (word) => [lemmaTable[word] ?? word].flat();

// ── 단어와 한국어 뜻 ─────────────────────────────
const entries = new Map();
for (const file of ["dict-1", "dict-2"]) {
  for (const [term, [senses]] of Object.entries(json(`@langle/en-ko/${file}.json`))) {
    if (!/^[a-z][a-z' -]*$/.test(term) || entries.has(term)) continue;
    const ko = senses
      .map(([pos, meaning, gloss]) => [pos, meaning.replace(/\([^)]*[一-鿿][^)]*\)/g, ""), ...(gloss ? [gloss] : [])])
      .filter(([, meaning]) => /[가-힣]/.test(meaning));
    if (ko.length) entries.set(term, { ko });
  }
}
// 한국어 뜻이 없어도 자주 쓰는 단어는 철자 확인과 예문에 쓴다.
for (const word of rank.keys()) if (/^[a-z]{2,}$/.test(word) && !entries.has(word)) entries.set(word, {});

// ── 예문 ─────────────────────────────────────
// 학생용 시험지에 맞지 않는 내용과 등장인물 이름 위주의 문장을 뺀다.
const unfit = /\b(kill\w*|murder\w*|suicid\w*|sex\w*|nak(?:ed|ing)|nude|rap(?:e|ed|ist)|whore|prostitut\w*|bitch|bastard|fuck\w*|shit\w*|ass|damn\w*|hell|idiots?|stupid|dumb|drunk\w*|beers?|wine|whisk\w*|vodka|alcohol\w*|drugs?|cocaine|heroin|marijuana|smok\w*|cigar\w*|tobacco|guns?|bombs?|shot|corpse|hitler|nazis?|terroris\w*|tortur\w*|breasts?|condom\w*|pregnan\w*|virgin\w*|gay|lesbian\w*|porn\w*|kiss\w*|lover|mistress|die|died|dies|dead|death|hanged|blood\w*|jews?|muslims?|islam\w*|communis\w*|abortion\w*|divorc\w*|fat|ugly|feminis\w*|gods?|lord|bible|church|malice|corruption|politic\w*|war|weapons?)\b/i;
const sentences = [...new Set(json("tatoeba-sentence-pairs-in-mandarin-chinese-english/sentences.json").map((row) => row[3].trim()))]
  .filter((sentence) => /^[A-Z][A-Za-z ,'’-]+[.?!]$/.test(sentence) && !unfit.test(sentence) && !/\b(?:Tom|Mary)\b/.test(sentence))
  .map((sentence) => ({ sentence, words: [...sentence.matchAll(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)].map((m) => ({ at: m.index, word: m[0], low: m[0].toLowerCase() })) }))
  .filter(({ words }) => words.length >= 6 && words.length <= 15);

const found = new Map();
const note = (term, item, first, last) => {
  if (!entries.has(term)) return;
  const end = last.at + last.word.length;
  const marked = `${item.sentence.slice(0, first.at)}[${item.sentence.slice(first.at, end)}]${item.sentence.slice(end)}`;
  // 나머지 단어가 쉬울수록 좋은 예문이다. 너무 짧으면 단서가 없어 뒤로 미룬다.
  const others = item.words.filter((w) => w.at < first.at || w.at > last.at);
  const hardest = Math.max(...others.map((w) => Math.min(...lemmas(w.low).map(rankOf), rankOf(w.low))));
  const names = others.filter((w, i) => i > 0 && /^[A-Z]/.test(w.word) && w.low !== "i" && !w.low.startsWith("i'")).length;
  const list = found.get(term) ?? found.set(term, []).get(term);
  list.push([hardest + names * 12000 + (item.words.length < 8 ? 2500 : 0), marked]);
};
for (const item of sentences) {
  const seen = new Set();
  item.words.forEach((word, i) => {
    for (const term of new Set([word.low, ...lemmas(word.low)])) {
      if (!seen.has(term)) { seen.add(term); note(term, item, word, word); }
      for (let n = 1; n <= 3 && i + n < item.words.length; n++) {
        const phrase = [term, ...item.words.slice(i + 1, i + 1 + n).map((w) => w.low)].join(" ");
        if (entries.has(phrase) && !seen.has(phrase)) { seen.add(phrase); note(phrase, item, word, item.words[i + n]); }
      }
    }
  });
}
for (const [term, list] of found) {
  list.sort((a, b) => a[0] - b[0]);
  entries.get(term).s = list.slice(0, SENTENCES_PER_WORD).map(([, sentence]) => sentence);
}

// ── 영영풀이와 파생어 (WordNet) ───────────────────
const posNames = { noun: "noun", verb: "verb", adj: "adjective", adv: "adverb" };
const posFiles = { n: "noun", v: "verb", a: "adj", s: "adj", r: "adv" };
const synsets = {};
for (const pos of Object.keys(posNames)) {
  synsets[pos] = new Map();
  for (const line of text(`wordnet-db/dict/data.${pos}`).split("\n")) {
    if (line.startsWith(" ") || !line) continue;
    const [head, gloss] = line.split(" | ");
    const f = head.split(" ");
    const count = parseInt(f[3], 16);
    const words = Array.from({ length: count }, (_, i) => f[4 + i * 2].replace(/\([a-z]+\)$/, "").toLowerCase().replace(/_/g, " "));
    const at = 4 + count * 2;
    const links = Array.from({ length: Number(f[at]) }, (_, i) => f.slice(at + 1 + i * 4, at + 5 + i * 4));
    synsets[pos].set(f[0], { words, links, gloss: gloss.split(/; "/)[0].trim() });
  }
}
const family = new Map();
const relate = (a, b) => {
  if (a === b || a.includes(" ") || b.includes(" ") || lemmas(b).includes(a) || lemmas(a).includes(b)) return;
  // contain과 continent처럼 어원만 같은 짝은 뺀다.
  let same = 0;
  while (same < a.length && a[same] === b[same]) same++;
  if (same < Math.max(3, Math.min(a.length, b.length) * 0.6)) return;
  (family.get(a) ?? family.set(a, new Set()).get(a)).add(b);
};
for (const [pos, all] of Object.entries(synsets)) {
  for (const { words, links } of all.values()) {
    for (const [symbol, offset, targetPos, pair] of links) {
      if (symbol !== "+" && !(symbol === "\\" && pos === "adv")) continue;
      const target = synsets[posFiles[targetPos]].get(offset);
      const from = words[parseInt(pair.slice(0, 2), 16) - 1];
      const to = target?.words[parseInt(pair.slice(2), 16) - 1];
      if (from && to) { relate(from, to); relate(to, from); }
    }
  }
}
for (const pos of Object.keys(posNames)) {
  for (const line of text(`wordnet-db/dict/index.${pos}`).split("\n")) {
    if (line.startsWith(" ") || !line) continue;
    const f = line.trim().split(" ");
    const term = f[0].replace(/_/g, " ");
    const entry = entries.get(term);
    if (!entry) continue;
    const stem = term.slice(0, Math.max(4, term.length - 3));
    const definitions = f.slice(-Number(f[2])).slice(0, 4)
      .map((offset, order) => [synsets[pos].get(offset).gloss.replace(/^\([^)]*\)\s*/, ""), order])
      .filter(([gloss]) => gloss.length >= 8 && gloss.length <= 110 && !gloss.toLowerCase().includes(stem) && !unfit.test(gloss));
    if (definitions.length) (entry.d ??= []).push(...definitions.map(([definition, order]) => [posNames[pos], definition, order]));
  }
}
for (const [term, entry] of entries) {
  // 파생어가 들어간 예문. 빈칸에는 파생어가, 괄호에는 원래 단어가 들어간다.
  const derived = [...(family.get(term) ?? [])].filter((word) => rankOf(word) < 15000).sort((a, b) => rankOf(a) - rankOf(b));
  const items = derived.flatMap((word) =>
    (found.get(word) ?? []).filter(([, s]) => s.toLowerCase().includes(`[${word}]`)).slice(0, 2).map(([, s]) => s));
  if (items.length) entry.f = items.slice(0, 4);
  if (rank.has(term)) entry.r = rank.get(term);
}

// ── 저장 ─────────────────────────────────────
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
let size = 0;
for (const letter of "abcdefghijklmnopqrstuvwxyz") {
  const body = JSON.stringify(Object.fromEntries([...entries].filter(([term]) => term[0] === letter)));
  size += body.length;
  writeFileSync(new URL(`${letter}.json`, out), body);
}
console.log(`단어 ${entries.size}개, 예문이 있는 단어 ${found.size}개, ${(size / 1e6).toFixed(1)}MB`);
