import { describe, expect, it } from "vitest";
import { clozeFor, markBlank, renderCloze } from "@/lib/cloze";
import { buildQuestions, passCount, wordsWithoutCloze, type SheetOptions } from "@/lib/sheet";
import { makeWord } from "@/lib/words";

const words = Array.from({ length: 40 }, (_, i) => makeWord({ term: `word${i}`, meanings: [`뜻${i}`, `의미${i}`] }));
const base: SheetOptions = {
  type: "meaning", words, count: 40, shuffle: false, meaningPercent: 50, firstLetterHint: true,
};

describe("passCount", () => {
  it.each([[30, 26], [40, 34], [20, 17], [19, 17], [100, 85], [1, 1], [0, 0]])("%i문항이면 %i개", (total, needed) => {
    expect(passCount(total)).toBe(needed);
  });
});

describe("buildQuestions", () => {
  it("뜻 쓰기는 영단어를, 영단어 쓰기는 뜻을 보여 준다", () => {
    expect(buildQuestions(base)[0]).toMatchObject({ prompt: "word0", answer: "뜻0, 의미0" });
    expect(buildQuestions({ ...base, type: "term" })[0]).toMatchObject({ prompt: "뜻0, 의미0", answer: "word0" });
  });
  it("섞어도 단어가 빠지거나 겹치지 않는다", () => {
    const prompts = buildQuestions({ ...base, shuffle: true }).map((q) => q.prompt);
    expect(prompts).not.toEqual(words.map((w) => w.term));
    expect(new Set(prompts)).toEqual(new Set(words.map((w) => w.term)));
  });
  it("문항 수를 줄이고 섞지 않으면 원래 순서를 지킨다", () => {
    const numbers = buildQuestions({ ...base, count: 10 }).map((q) => Number(q.prompt.slice(4)));
    expect(numbers).toHaveLength(10);
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
  });
  it("복합은 정한 비율로 섞는다", () => {
    const questions = buildQuestions({ ...base, type: "mixed", meaningPercent: 30 });
    expect(questions.filter((q) => q.kind === "meaning")).toHaveLength(12);
    expect(questions.filter((q) => q.kind === "term")).toHaveLength(28);
  });
});

describe("빈칸 예문", () => {
  it.each([
    ["He abandoned the car.", "abandon", "He [abandoned] the car."],
    ["She is making a cake.", "make", "She is [making] a cake."],
    ["He stopped.", "stop", "He [stopped]."],
    ["She studies hard.", "study", "She [studies] hard."],
    ["I am looking for it.", "look for", "I am [looking for] it."],
    ["The cart is art.", "art", "The cart is [art]."],
  ])("%s", (example, term, expected) => {
    expect(markBlank(example, term)).toBe(expected);
  });
  it("단어가 없으면 null", () => {
    expect(markBlank("He went home.", "go")).toBeNull();
    expect(markBlank("", "go")).toBeNull();
  });
  it("첫 글자 힌트와 떨어진 빈칸을 처리한다", () => {
    expect(renderCloze("He [gave] it [up].", true)).toEqual({
      prompt: "He g__________ it u__________.", answer: "gave … up",
    });
    expect(renderCloze("He [went].", false).prompt).not.toContain("w_");
  });
  it("예문이 없는 단어를 알려 주고, 저장된 예문을 먼저 쓴다", () => {
    const ready = makeWord({ term: "stop", example: "He stopped.", exampleKo: "그는 멈췄다." });
    const edited = { ...ready, cloze: { sentence: "[Stop] it.", translation: "그만해." } };
    expect(wordsWithoutCloze([ready, words[0]])).toEqual([words[0]]);
    expect(clozeFor(edited)?.sentence).toBe("[Stop] it.");
    expect(buildQuestions({ ...base, type: "cloze", words: [ready], count: 1 })).toEqual([
      { kind: "cloze", prompt: "He s__________.", hint: "그는 멈췄다.", answer: "stopped" },
    ]);
  });
});
