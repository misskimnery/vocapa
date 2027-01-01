import { describe, expect, it } from "vitest";
import { backFromAnswer, wordsFromAnswer } from "@/lib/answers";
import { backChatPrompt, extractChatPrompt } from "@/lib/prompts";

describe("채팅 답변 읽기", () => {
  it("설명과 코드 블록 표시가 섞여 있어도 단어를 읽는다", () => {
    const words = wordsFromAnswer(
      '정리했어요.\n```json\n{"words":[{"term":"abandon","meanings":["버리다, 포기하다"],"pos":null},{"term":"lack","meanings":"부족"},{"term":"keen"}]}\n```\n확인해 주세요.',
    );
    expect(words).toMatchObject([
      { term: "abandon", meanings: ["버리다", "포기하다"], pos: "", uncertain: false },
      { term: "lack", meanings: ["부족"] },
      { term: "keen", meanings: [], uncertain: true },
    ]);
  });
  it("잘린 답변과 엉뚱한 글은 이유를 알려 준다", () => {
    expect(() => wordsFromAnswer('{"words":[{"term":"abandon"},{"te')).toThrow("잘렸거나");
    expect(() => wordsFromAnswer("안녕하세요")).toThrow("Claude 답변이 아니에요");
    expect(() => wordsFromAnswer('{"choice":[]}')).toThrow("단어 목록");
    expect(() => wordsFromAnswer('{"words":[]}')).toThrow("단어가 없어요");
  });
  it("형식이 틀린 문항만 빼고 뒷면을 읽는다", () => {
    const back = backFromAnswer('{"fill":[{"sentence":"It [fell].","base":"fall"},{"sentence":"no base [x]"}],"match":null}');
    expect(back.fill).toEqual([{ sentence: "It [fell].", base: "fall" }]);
    expect(back.passage).toEqual({ title: "", text: "" });
    expect(() => backFromAnswer('{"words":[]}')).toThrow("응용문제");
  });
  it("요청문에 형식 예시와 단어가 들어간다", () => {
    expect(extractChatPrompt).toContain('"example_ko"');
    const prompt = backChatPrompt([{ kind: "term", term: "lack", meaning: "부족", pos: "n." }], "고등");
    expect(prompt).toContain('{"term":"lack","meaning":"부족","pos":"n."}');
    expect(prompt).toContain("high school");
    expect(prompt).not.toContain("undefined");
  });
});
