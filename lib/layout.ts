import { makeWord, splitMeanings } from "./words";
import type { Word } from "./types";

/** 사진에서 읽은 글자 한 덩어리와 그 위치 */
export type Box = { text: string; confidence: number; x: number; y: number; width: number; height: number };

type Piece = { kind: "term" | "ko" | "pos" | "sentence"; text: string; confidence: number; left: number; right: number; y: number; height: number };

const hangul = /[가-힣]/;
const posWords = "n|v|vt|vi|a|ad|adj|adv|prep|conj|pron|int|phr|aux|명|동|형|부|전|접|대|숙";
const onlyPos = new RegExp(`^[([<]?(${posWords})[.,]?[)\\]>]?$`, "i");
const posAtEnd = new RegExp(`\\s*[([<]?\\b(${posWords})[.)\\]>]+$`, "i");
const posAtStart = new RegExp(`^[([<]?(${posWords})(?:[.)\\]>]+\\s*|\\s+(?=[①-⑳(]))`, "i");

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

/** 번호, 체크 상자, 발음 기호를 떼고 영어·한국어·품사 조각으로 나눈다. */
function piecesOf(box: Box): Piece[] {
  const pieces: Piece[] = [];
  const perChar = box.width / Math.max(1, box.text.length);
  const add = (kind: Piece["kind"], text: string, from: number) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const left = box.x + from * perChar;
    pieces.push({
      kind, text: trimmed, confidence: box.confidence, left, right: left + text.length * perChar,
      y: box.y + box.height / 2, height: box.height,
    });
  };
  // 발음 기호는 길이를 유지한 채 지워 뒤쪽 글자의 위치가 밀리지 않게 한다.
  const text = box.text.replace(/\[[^\]]*(?:\]|$)|\/[^/]*[^\x00-\x7f가-힣][^/]*\//g, (found) =>
    hangul.test(found) ? found : " ".repeat(found.length));
  const firstKo = text.search(/[~～(〈<]*[가-힣]/);
  // 영어가 한국어 뒤에 오는 경우(2단이 붙어 읽힘)는 그 자리에서 다시 나눈다.
  const latin = (part: string, from: number) => {
    const number = part.match(/^[\s□☐■▢○●•·*\-–.]*(?:\d{1,4}\s*[.):]?(?=\s|[A-Za-z]|$))?[\s□☐■▢.)]*/)![0].length;
    let body = part.slice(number).replace(/[\s:=\-–,·|]+$/, "");
    const start = from + number;
    if (onlyPos.test(body.trim())) return add("pos", body, start);
    // 한 글자는 옆 상자의 글자가 잘려 들어온 것이다.
    if (!/[a-z].*[a-z]/i.test(body)) return;
    let pos = "";
    body = body.replace(posAtEnd, (found) => { pos = found; return ""; });
    const words = body.trim().split(/\s+/);
    const sentence = words.length >= 3 && (/[.?!]["”']?$/.test(body.trim()) || (words.length >= 5 && /^[A-Z]/.test(body)));
    add(sentence ? "sentence" : "term", body, start);
    if (pos) add("pos", pos, start + body.length);
  };
  if (firstKo < 0) {
    latin(text, 0);
    return pieces;
  }
  const lead = text.slice(0, firstKo);
  // "v. ① 버리다"의 품사와 뜻 번호
  const posOnly = lead.replace(/[①-⑳\d.\s)]+$/, "");
  const pos = lead.trim().match(posAtStart) ?? (onlyPos.test(posOnly.trim()) ? [posOnly] : null);
  if (pos) add("pos", pos[0], 0);
  else latin(lead.replace(/[①-⑳]\s*$/, ""), 0);
  let rest = text.slice(firstKo);
  const nextTerm = rest.search(/(?<=[가-힣)\]~]\s*)\s\d{0,3}[.)]?\s*[a-z]{3,}/i);
  if (nextTerm > 0) {
    latin(rest.slice(nextTerm), firstKo + nextTerm);
    rest = rest.slice(0, nextTerm);
  }
  add("ko", lead.match(/[①-⑳]\s*$/) ? `① ${rest}` : rest, firstKo);
  return pieces;
}

/** 영단어의 왼쪽 끝이 모여 있는 곳을 찾아 단으로 나눈다. */
function columnsOf(terms: Piece[], pageWidth: number): { start: number; terms: Piece[] }[] {
  const sorted = [...terms].sort((a, b) => a.left - b.left);
  const columns: { start: number; terms: Piece[] }[] = [];
  let previous = -Infinity;
  for (const term of sorted) {
    if (term.left - previous > pageWidth * 0.06) columns.push({ start: term.left, terms: [] });
    columns.at(-1)!.terms.push(term);
    previous = term.left;
  }
  return columns;
}

/** 단 안에서 영단어와 뜻의 높이가 가장 잘 맞는 기울기. 사진이 비스듬해도 옆 줄 뜻과 엇갈리지 않게 한다. */
function slopeOf(terms: Piece[], kos: Piece[], line: number): number {
  let best = { slope: 0, cost: Infinity };
  for (let step = -40; step <= 40; step++) {
    const slope = step / 250;
    let cost = Math.abs(slope) * terms.length * 1.5;
    for (const term of terms) {
      let nearest = 1;
      for (const ko of kos) nearest = Math.min(nearest, Math.abs(ko.y - term.y - slope * (ko.left - term.left)) / line);
      cost += nearest;
    }
    if (cost < best.cost) best = { slope, cost };
  }
  return best.slope;
}

const meaningMark = /\s*(?:[①-⑳]|(?<![가-힣\d])\d[.)])\s*/g;

function cleanMeaning(text: string): string {
  return text
    .replace(meaningMark, ", ")
    // 쉼표가 빠진 "다가가다 접근하다"
    .replace(/([가-힣]다)[.\s]\s*(?=[~가-힣][~가-힣 ]*다(?:$|,))/g, "$1, ")
    .replace(/([가-힣]다)(?=[가-힣]{2,}다(?:$|[\s,]))/g, "$1, ")
    .replace(/\s*,\s*/g, ", ")
    .replace(/\s+\)/g, ")")
    .replace(/^[\s,:;=.\-–]+|[\s,:;=.\-–|]+$/g, "");
}

/** 붙어서 읽힌 흔한 표현의 띄어쓰기를 되돌린다. */
export function spaceKorean(text: string): string {
  return text
    .replace(/([가-힣])(수\s*(?:있|없))/g, (found, before: string, rest: string) =>
      (before.charCodeAt(0) - 0xac00) % 28 === 8 ? `${before} ${rest.replace(/\s/g, "")}` : found)
    .replace(/(^|\s)수(있|없)/g, "$1수 $2")
    .replace(/^(~[할될을])(?=[가-힣]{2,})/g, "$1 ")
    .replace(/([가-힣][을를])(?=[가-힣]{1,}다(?:$|[\s,]))/g, "$1 ")
    .replace(/([가-힣]게)(?=(?:하|되)다)/g, "$1 ")
    .replace(/([가-힣][이가])(?=많[은다])/g, "$1 ")
    .replace(/([가-힣])(것\s*같)/g, (found, before: string) =>
      [4, 8].includes((before.charCodeAt(0) - 0xac00) % 28) ? `${before} 것 같` : found);
}

/** "Day 05 필수 영단어", "Unit 3" 같은 제목과 표의 머리글 */
const heading = /^(?:(?:day|unit|lesson|chapter|week|part|step|voca\w*)[\s.#-]*\d+\b.*|word|words|meaning|english|korean|영단어|단어|뜻|의미|품사)$/i;

/** 사진에서 읽은 글자들을 단어와 뜻으로 짝짓는다. 애매한 것은 확인이 필요한 단어로 표시한다. */
export function wordsFromBoxes(boxes: Box[]): Word[] {
  const pieces = boxes.filter((box) => !heading.test(box.text.trim())).flatMap(piecesOf);
  const kos = pieces.filter((piece) => piece.kind === "ko");
  const candidates = pieces.filter((piece) => piece.kind === "term");
  if (candidates.length === 0) return [];
  const pageWidth = Math.max(...pieces.map((p) => p.right)) - Math.min(...pieces.map((p) => p.left));
  const line = median(pieces.map((piece) => piece.height)) || 1;

  // 오른쪽에 뜻이 나란히 있는 단만 단어 단으로 본다. 예문 속 영어나 제목이 단어로 섞이는 것을 막는다.
  const groups = columnsOf(candidates, pageWidth);
  const isTermColumn = (group: (typeof groups)[number], end: number) => {
    const near = group.terms.filter((term) =>
      kos.some((ko) => ko.left > term.left && ko.left < end && Math.abs(ko.y - term.y) < line * 1.3 + Math.abs(ko.left - term.left) * 0.1));
    return near.length >= Math.max(1, group.terms.length * 0.4);
  };
  let columns = groups.filter((group) => isTermColumn(group, Infinity));
  const largest = Math.max(0, ...columns.map((column) => column.terms.length));
  columns = columns.filter((column) => column.terms.length >= Math.max(1, largest * 0.15));
  // 뜻이 단어 아래에 있는 배치
  if (columns.length === 0) columns = groups;

  const words: Word[] = [];
  columns.forEach((column, index) => {
    const end = columns[index + 1]?.start ?? Infinity;
    const margin = pageWidth * 0.02;
    const inside = (piece: Piece) => piece.left >= column.start - margin && piece.left < end - margin;
    const mine = kos.filter(inside);
    const terms = [...column.terms].sort((a, b) => a.y - b.y);
    const slope = slopeOf(terms, mine, line);
    const level = (piece: Piece) => piece.y - slope * (piece.left - column.start);

    const rows = terms.map((term) => ({ term, y: level(term), ko: [] as Piece[], pos: "", sentences: [] as Piece[], doubtful: false }));
    const gap = median(rows.slice(1).map((row, i) => row.y - rows[i].y)) || line;
    // 같은 줄에서 둘로 나뉘어 읽힌 숙어를 합친다.
    for (let i = rows.length - 1; i > 0; i--) {
      if (Math.abs(rows[i].y - rows[i - 1].y) > line * 0.4) continue;
      const [a, b] = [rows[i - 1].term, rows[i].term].sort((p, q) => p.left - q.left);
      if (b.left < a.right - line) continue;
      rows[i - 1].term = { ...a, text: `${a.text} ${b.text}`, right: b.right, confidence: Math.min(a.confidence, b.confidence) };
      rows.splice(i, 1);
    }

    const others = pieces.filter((piece) => piece.kind !== "term" && inside(piece)).sort((a, b) => level(a) - level(b) || a.left - b.left);
    const nearest = (y: number) => rows.reduce((best, row) => (Math.abs(row.y - y) < Math.abs(best.y - y) ? row : best), rows[0]);
    const sameLine = (piece: Piece) => {
      const row = nearest(level(piece));
      return Math.abs(row.y - level(piece)) < Math.min(line * 0.6, gap * 0.5) ? row : undefined;
    };
    const direct = new Map(others.map((piece) => [piece, sameLine(piece)]));
    const filled = new Set([...direct].filter(([piece, row]) => row && piece.kind === "ko").map(([, row]) => row));
    // 영단어를 못 읽은 줄의 뜻. 앞 단어의 뜻에 섞이지 않게 빈 단어로 남겨 선생님이 채우게 한다.
    for (const piece of others.filter((other) => other.kind === "ko" && !direct.get(other))) {
      const y = level(piece);
      const above = rows.filter((row) => row.y <= y).at(-1);
      const below = rows.find((row) => row.y > y);
      if ((above && !filled.has(above)) || (below && !filled.has(below))) continue;
      if (above && others.some((other) => other.kind === "sentence" && level(other) > above.y && level(other) < y + line * 0.5)) continue;
      const hasPos = others.some((other) => other.kind === "pos" && !direct.get(other) && Math.abs(level(other) - y) < line * 0.5);
      const farBelow = gap > line * 1.6 && above !== undefined && y - above.y > gap * 0.75;
      if (!hasPos && !farBelow) continue;
      const row = { term: { ...piece, kind: "term" as const, text: "" }, y, ko: [], pos: "", sentences: [], doubtful: true };
      rows.push(row);
      rows.sort((a, b) => a.y - b.y);
      filled.add(row);
      for (const other of others) if (!direct.get(other) && Math.abs(level(other) - y) < line * 0.5) direct.set(other, row);
    }
    for (const piece of others) {
      let row = direct.get(piece);
      if (!row) {
        const y = level(piece);
        const above = rows.filter((candidate) => candidate.y <= y).at(-1);
        const below = rows.find((candidate) => candidate.y > y);
        // 뜻이 두 줄이고 단어가 그 가운데에 있으면 첫 줄은 아래 단어의 것이다.
        if (below && !filled.has(below) && below.y - y < line * 1.2) row = below;
        else if (above && y - above.y < Math.max(gap * 1.2, line * 4)) {
          row = above;
          if (piece.kind === "ko" && row.sentences.length === 0 && y - above.y > gap * 0.75) row.doubtful = true;
        }
      }
      if (!row) continue;
      if (piece.kind === "pos") row.pos ||= piece.text.replace(/[()[\]<>]/g, "").replace(/,$/, ".").toLowerCase();
      else if (piece.kind === "sentence") row.sentences.push(piece);
      else row.ko.push(piece);
    }

    for (const row of rows) {
      const firstSentence = row.sentences[0];
      const isTranslation = (ko: Piece) =>
        (firstSentence !== undefined && level(ko) > level(firstSentence) - line * 0.3) || /\s\S+[다요까][.?!]$/.test(ko.text);
      const meanings = row.ko.filter((ko) => !isTranslation(ko));
      const text = spaceKorean(cleanMeaning(meanings.map((ko) => ko.text).join(" ")));
      const weakest = Math.min(row.term.confidence, ...meanings.map((ko) => ko.confidence));
      words.push(makeWord({
        term: cleanTerm(row.term.text),
        pos: row.pos,
        meanings: splitMeanings(text),
        example: row.sentences.map((piece) => piece.text).join(" "),
        exampleKo: row.ko.filter(isTranslation).map((ko) => ko.text).join(" "),
        uncertain: row.doubtful || weakest < 0.75 || meanings.length === 0,
      }));
    }
  });
  return dropHeadings(words);
}

function cleanTerm(text: string): string {
  return text.replace(/[’`´]/g, "'").replace(/\s+/g, " ").replace(/^[^A-Za-z~(]+|[^A-Za-z~).']+$/g, "").trim();
}

/** 뜻이 없고 "Day 5"처럼 제목으로 보이는 것을 뺀다. */
function dropHeadings(words: Word[]): Word[] {
  return words.filter((word) =>
    (word.term || word.meanings.length > 0) && !(word.meanings.length === 0 && (/^(?:day|unit|lesson|chapter|week|part|test|voca\w*|words?|page|no)\b/i.test(word.term) || word.term.length < 2)));
}
