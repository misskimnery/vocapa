import { describe, expect, it } from "vitest";
import { makeBack } from "@/lib/auto-back";
import { answerOf } from "@/lib/back";
import type { Dictionary } from "@/lib/data";
import type { Question } from "@/lib/types";

const names = Array.from({ length: 50 }, (_, i) => `verb${String.fromCharCode(97 + (i % 26))}${i}`);
const dictionary: Dictionary = new Map(names.map((name, i) => [name, {
  ko: [["verb", `뜻${i}`, "sense alpha"]],
  s: [`We [${name}] the plan every day.`, `She wants to [${name}] it again.`],
  d: [["verb", `rare meaning ${i}`, 2], ["verb", `common meaning ${i}`, 0]],
  f: i % 3 ? undefined : [`The [${name}ment] was good.`],
}]));
const questions = names.map((term, i): Question => ({ kind: "term", term, meaning: `뜻${i}`, pos: "v." }));

describe("makeBack", () => {
  it("80단어 시험지 한 면을 채우고 같은 단어를 겹쳐 쓰지 않는다", () => {
    const back = makeBack(questions, "중등", dictionary);
    expect([back.choice, back.fill, back.match, back.formation].map((items) => items.length)).toEqual([10, 10, 10, 8]);
    const terms = [...back.choice.map((q) => answerOf(q.sentence)), ...back.fill.map((q) => q.base), ...back.match.map((q) => q.term), ...back.formation.map((q) => q.base)];
    expect(new Set(terms).size).toBe(38);
  });
  it("보기 세 개는 시험지에 나온 다른 단어다", () => {
    for (const { sentence, distractors } of makeBack(questions, "고등", dictionary).choice) {
      expect(new Set([answerOf(sentence), ...distractors]).size).toBe(4);
      expect(distractors.every((word) => names.includes(word))).toBe(true);
    }
  });
  it("흔한 뜻의 풀이를 쓴다", () => {
    expect(makeBack(questions, "중등", dictionary).match.every((item) => item.definition.startsWith("common"))).toBe(true);
  });
  it("품사가 다르게 쓰인 예문을 쓰지 않는다", () => {
    const noun: Dictionary = new Map([["attempt", { ko: [["noun", "시도"]], s: ["What would you [attempt] to do?", "It was his first [attempt]."] }]]);
    const back = makeBack([{ kind: "term", term: "attempt", meaning: "시도", pos: "n." }], "고등", noun);
    expect(back.fill).toEqual([{ sentence: "It was his first [attempt].", base: "attempt" }]);
  });
  it("사전에 없는 단어뿐이면 빈 뒷면을 돌려준다", () => {
    const back = makeBack([{ kind: "term", term: "qwxz", meaning: "없음", pos: "" }], "중등", new Map());
    expect(back.fill).toHaveLength(0);
  });
});
