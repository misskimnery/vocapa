import { describe, expect, it } from "vitest";
import { cleanBack, countBack, splitBlanks, stableShuffle } from "@/lib/back";
import { buildQuestions, passCount, type SheetOptions } from "@/lib/sheet";
import type { Back } from "@/lib/types";
import { makeWord } from "@/lib/words";

const words = Array.from({ length: 40 }, (_, i) => makeWord({ term: `word${i}`, meanings: [`뜻${i}`, `의미${i}`] }));
const base: SheetOptions = { type: "meaning", words, count: 40, shuffle: false, meaningPercent: 50 };

describe("passCount", () => {
  it.each([[30, 26], [40, 34], [20, 17], [19, 17], [100, 85], [1, 1], [0, 0]])("%i문항이면 %i개", (total, needed) => {
    expect(passCount(total)).toBe(needed);
  });
});

describe("buildQuestions", () => {
  it("종류에 맞는 문항을 만든다", () => {
    expect(buildQuestions(base)[0]).toEqual({ kind: "meaning", term: "word0", meaning: "뜻0, 의미0", pos: "" });
    expect(buildQuestions({ ...base, type: "term" }).every((q) => q.kind === "term")).toBe(true);
  });
  it("섞어도 단어가 빠지거나 겹치지 않는다", () => {
    const terms = buildQuestions({ ...base, shuffle: true }).map((q) => q.term);
    expect(terms).not.toEqual(words.map((w) => w.term));
    expect(new Set(terms)).toEqual(new Set(words.map((w) => w.term)));
    expect(terms).toHaveLength(40);
  });
  it("문항 수를 줄이고 섞지 않으면 원래 순서를 지킨다", () => {
    const numbers = buildQuestions({ ...base, count: 10 }).map((q) => Number(q.term.slice(4)));
    expect(numbers).toHaveLength(10);
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
  });
  it("복합은 정한 비율로 나누고 같은 종류끼리 모은다", () => {
    const kinds = buildQuestions({ ...base, type: "mixed", meaningPercent: 30, shuffle: true }).map((q) => q.kind);
    expect(kinds).toEqual([...Array(12).fill("meaning"), ...Array(28).fill("term")]);
  });
});

describe("뒷면", () => {
  const back: Back = {
    choice: [
      { sentence: "He [left].", distractors: ["came", "ate", "ran", "sat"] },
      { sentence: "No blank.", distractors: ["a", "b", "c"] },
      { sentence: "He [left].", distractors: ["Left", "ate", "ran"] },
    ],
    fill: [
      { sentence: "It [declined].", base: "decline" },
      { sentence: "It may [decline].", base: "Decline" },
      { sentence: "[A] and [b].", base: "x" },
    ],
    match: [{ term: "urgent", definition: "needing quick action" }, { term: "lack", definition: " " }],
    collocation: [{ phrase: "[make] a plan" }],
    formation: [{ sentence: "the [growth] of it", base: "grow" }],
    passage: { title: "T", text: "We [reduce] and [reuse]." },
  };
  it("풀 수 없는 문항을 뺀다", () => {
    const clean = cleanBack(back);
    expect(clean.choice).toEqual([{ sentence: "He [left].", distractors: ["came", "ate", "ran"] }]);
    expect(clean.fill.map((item) => item.base)).toEqual(["decline"]);
    expect(clean.match.map((item) => item.term)).toEqual(["urgent"]);
    expect(countBack(clean)).toBe(7);
  });
  it("빈칸을 기준으로 문장을 나눈다", () => {
    expect(splitBlanks("We [reduce] and [reuse].")).toEqual({ pieces: ["We ", " and ", "."], answers: ["reduce", "reuse"] });
    expect(splitBlanks("[make] a plan").pieces).toEqual(["", " a plan"]);
  });
  it("보기 순서는 늘 같고, 시험지마다 다르며, 정답이 한 자리에 몰리지 않는다", () => {
    const items = ["a", "b", "c", "d"];
    expect(stableShuffle(items, "s1")).toEqual(stableShuffle([...items].reverse(), "s1"));
    const positions = Array.from({ length: 400 }, (_, i) => stableShuffle(items, `sheet${i}`).indexOf("a"));
    for (const place of [0, 1, 2, 3]) expect(positions.filter((p) => p === place).length).toBeGreaterThan(60);
  });
});
