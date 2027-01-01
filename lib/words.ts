import type { Word } from "./types";

export type WordDraft = Partial<Omit<Word, "id">>;

export function makeWord(draft: WordDraft = {}): Word {
  return {
    term: "",
    meanings: [],
    pos: "",
    example: "",
    exampleKo: "",
    uncertain: false,
    ...draft,
    id: crypto.randomUUID(),
  };
}

/** "버리다, (돈, 시간을) 쓰다"를 뜻별로 나눈다. 괄호 안의 쉼표는 나누지 않는다. */
export function splitMeanings(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of text) {
    if ("([{（".includes(char)) depth++;
    if (")]}）".includes(char)) depth = Math.max(0, depth - 1);
    if (depth === 0 && ",;/，；\n".includes(char)) {
      parts.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  parts.push(current);
  const cleaned = parts
    .map((part) => part.replace(/^\s*(?:\d+[.)]|[①-⑳])\s*/, "").trim())
    .filter(Boolean);
  return [...new Set(cleaned)];
}

const hangul = /[가-힣]/;
const posPattern =
  /^\(?(?:n|v|vt|vi|a|ad|adj|adv|prep|conj|pron|int|phr|noun|verb|adjective|adverb|명|동|형|부|전|접|대|명사|동사|형용사|부사|전치사|접속사|대명사|숙어)\.?\)?$/i;

const headerNames: Record<"term" | "meanings" | "pos" | "example" | "exampleKo", RegExp> = {
  exampleKo: /^(예문\s*)?(해석|번역)$|^예문\s*뜻$|translation/i,
  example: /예문|example|sentence/i,
  pos: /품사|^pos$|part of speech/i,
  meanings: /뜻|의미|해석|meaning|korean|한국어|한글/i,
  term: /단어|어휘|영어|word|term|english|vocab/i,
};
type Column = keyof typeof headerNames;

function columnsFromHeader(row: string[]): Partial<Record<Column, number>> | null {
  const columns: Partial<Record<Column, number>> = {};
  row.forEach((cell, index) => {
    const name = (Object.keys(headerNames) as Column[]).find(
      (key) => columns[key] === undefined && headerNames[key].test(cell),
    );
    if (name) columns[name] = index;
  });
  return columns.term !== undefined && columns.meanings !== undefined ? columns : null;
}

function columnsFromContent(rows: string[][]): Partial<Record<Column, number>> {
  const columns: Partial<Record<Column, number>> = {};
  const width = Math.max(...rows.map((row) => row.length));
  for (let index = 0; index < width; index++) {
    const cells = rows.map((row) => row[index] ?? "").filter(Boolean);
    const most = (test: (cell: string) => boolean) =>
      cells.length > 0 && cells.filter(test).length > cells.length / 2;
    let name: Column | undefined;
    if (most((cell) => posPattern.test(cell))) name = "pos";
    else if (most((cell) => hangul.test(cell))) {
      name = columns.meanings === undefined ? "meanings" : "exampleKo";
    } else if (most((cell) => /[a-z]/i.test(cell))) {
      name = columns.term === undefined ? "term" : "example";
    }
    if (name && columns[name] === undefined) columns[name] = index;
  }
  return columns;
}

/** 엑셀·CSV의 표를 단어 목록으로 바꾼다. 제목 줄이 없으면 내용으로 열을 짐작한다. */
export function wordsFromRows(rawRows: unknown[][]): Word[] {
  const rows = rawRows
    .map((row) => row.map((cell) => String(cell ?? "").trim()))
    .filter((row) => row.some(Boolean));
  if (rows.length === 0) return [];

  // 표 위에 제목이 한두 줄 있는 파일이 많아 앞쪽 몇 줄에서 제목 줄을 찾는다.
  const headerIndex = rows.slice(0, 5).findIndex((row) => columnsFromHeader(row) !== null);
  const columns =
    headerIndex >= 0 ? columnsFromHeader(rows[headerIndex])! : columnsFromContent(rows);
  const body = headerIndex >= 0 ? rows.slice(headerIndex + 1) : rows;
  if (columns.term === undefined) return [];

  const get = (row: string[], name: Column) =>
    columns[name] === undefined ? "" : (row[columns[name]] ?? "");
  return body
    .filter((row) => get(row, "term") || get(row, "meanings"))
    .map((row) => {
      const term = get(row, "term");
      const meanings = splitMeanings(get(row, "meanings"));
      return makeWord({
        term,
        meanings,
        pos: get(row, "pos"),
        example: get(row, "example"),
        exampleKo: get(row, "exampleKo"),
        uncertain: !term || meanings.length === 0,
      });
    });
}

/** 붙여 넣은 글을 한 줄에 한 단어씩 읽는다. 예: "1. abandon v. 버리다, 포기하다" */
export function wordsFromText(text: string): Word[] {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  if (lines.length > 0 && lines.filter((line) => line.includes("\t")).length > lines.length / 2) {
    return wordsFromRows(lines.map((line) => line.split("\t")));
  }
  return lines.map((raw) => {
    const line = raw.trim().replace(/^(?:\d+\s*[.)]|\d+\s+|[-•*]\s+)\s*/, "");
    const firstHangul = line.search(/[(\[~〜]*[가-힣]/);
    if (firstHangul < 0) {
      return makeWord({ term: line.replace(/[\s:=\-–]+$/, ""), uncertain: true });
    }
    let term = line.slice(0, firstHangul).replace(/[\s:=\-–,]+$/, "").trim();
    let pos = "";
    const lastToken = term.match(/\s(\S+)$/)?.[1];
    if (lastToken && /\.|\(/.test(lastToken) && posPattern.test(lastToken)) {
      pos = lastToken;
      term = term.slice(0, -lastToken.length).trim();
    }
    const meanings = splitMeanings(line.slice(firstHangul));
    return makeWord({ term, pos, meanings, uncertain: !term || meanings.length === 0 });
  });
}

/** 확정 전에 고쳐야 할 점. 비어 있으면 확정할 수 있다. */
export function bookProblems(words: Word[]): string[] {
  const problems: string[] = [];
  if (words.length === 0) problems.push("단어가 없어요.");
  const incomplete = words.filter((w) => !w.term.trim() || w.meanings.length === 0).length;
  if (incomplete) problems.push(`영단어나 뜻이 비어 있는 줄이 ${incomplete}개 있어요.`);
  const uncertain = words.filter((w) => w.uncertain).length;
  if (uncertain) problems.push(`확인이 필요한 단어가 ${uncertain}개 남았어요.`);
  return problems;
}

/** 같은 영단어가 두 번 이상 들어간 경우. 확정을 막지는 않고 알려만 준다. */
export function duplicateTerms(words: Word[]): string[] {
  const seen = new Map<string, number>();
  for (const word of words) {
    const key = word.term.trim().toLowerCase();
    if (key) seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  return [...seen].filter(([, count]) => count > 1).map(([term]) => term);
}
