import { describe, expect, it } from "vitest";
import { bookProblems, duplicateTerms, makeWord, splitMeanings, wordsFromRows, wordsFromText } from "@/lib/words";

describe("splitMeanings", () => {
  it("쉼표·세미콜론으로 나누고 번호와 중복을 없앤다", () => {
    expect(splitMeanings("1. 버리다, 2. 포기하다; 버리다")).toEqual(["버리다", "포기하다"]);
  });
  it("괄호 안의 쉼표는 나누지 않는다", () => {
    expect(splitMeanings("(돈, 시간을) 쓰다, 소비하다")).toEqual(["(돈, 시간을) 쓰다", "소비하다"]);
  });
});

describe("wordsFromRows", () => {
  it("제목 줄로 열을 찾는다", () => {
    const [word, ...rest] = wordsFromRows([
      ["Day 1", "", "", "", ""],
      ["번호", "뜻", "영단어", "예문", "예문 해석"],
      [1, "버리다, 포기하다", "abandon", "He abandoned it.", "그는 그것을 버렸다."],
    ]);
    expect(rest).toEqual([]);
    expect(word).toMatchObject({
      term: "abandon",
      meanings: ["버리다", "포기하다"],
      example: "He abandoned it.",
      exampleKo: "그는 그것을 버렸다.",
      uncertain: false,
    });
  });
  it("제목 줄이 없으면 내용으로 열을 짐작한다", () => {
    const words = wordsFromRows([
      [1, "abandon", "v.", "버리다", "He abandoned the car.", "그는 차를 버렸다."],
      [2, "benefit", "n.", "이익", "It has many benefits.", "이점이 많다."],
    ]);
    expect(words[1]).toMatchObject({
      term: "benefit", pos: "n.", meanings: ["이익"],
      example: "It has many benefits.", exampleKo: "이점이 많다.",
    });
  });
  it("뜻이 빈 줄은 버리지 않고 확인 대상으로 둔다", () => {
    const words = wordsFromRows([["단어", "뜻"], ["abandon", ""], ["benefit", "이익"]]);
    expect(words.map((w) => w.uncertain)).toEqual([true, false]);
  });
});

describe("wordsFromText", () => {
  it("번호·품사·구분 기호가 섞인 줄을 읽는다", () => {
    const words = wordsFromText(
      "1. abandon v. 버리다, 포기하다\n\ngive up - 포기하다\nlook for: ~을 찾다\nspend (돈, 시간을) 쓰다",
    );
    expect(words.map((w) => [w.term, w.pos, w.meanings])).toEqual([
      ["abandon", "v.", ["버리다", "포기하다"]],
      ["give up", "", ["포기하다"]],
      ["look for", "", ["~을 찾다"]],
      ["spend", "", ["(돈, 시간을) 쓰다"]],
    ]);
  });
  it("엑셀에서 복사한 탭 구분 글을 읽는다", () => {
    expect(wordsFromText("abandon\t버리다\nbenefit\t이익")).toMatchObject([
      { term: "abandon", meanings: ["버리다"] },
      { term: "benefit", meanings: ["이익"] },
    ]);
  });
  it("뜻이 없는 줄은 확인 대상으로 둔다", () => {
    expect(wordsFromText("abandon")).toMatchObject([{ term: "abandon", uncertain: true }]);
  });
});

describe("확정 조건", () => {
  const good = makeWord({ term: "abandon", meanings: ["버리다"] });
  it("빈칸이나 미확인 단어가 있으면 막는다", () => {
    expect(bookProblems([good])).toEqual([]);
    expect(bookProblems([])).toHaveLength(1);
    expect(bookProblems([good, makeWord({ term: "x" }), { ...good, uncertain: true }])).toHaveLength(2);
  });
  it("중복 단어를 찾는다", () => {
    expect(duplicateTerms([good, makeWord({ term: " Abandon" })])).toEqual(["abandon"]);
  });
});
