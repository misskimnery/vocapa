import { describe, expect, it } from "vitest";
import { refineWords, type Dictionary } from "@/lib/data";
import { spaceKorean, wordsFromBoxes, type Box } from "@/lib/layout";

const box = (text: string, x: number, y: number, confidence = 0.98): Box =>
  ({ text, confidence, x, y, width: text.length * 20, height: 40 });
const brief = (boxes: Box[]) => wordsFromBoxes(boxes).map((w) => `${w.term}|${w.meanings.join(", ")}`);

describe("wordsFromBoxes", () => {
  it("2단 단어장을 왼쪽 단부터 읽고 번호와 제목을 뺀다", () => {
    const rows = ["abandon 버리다", "ability 능력", "abroad 해외로"].map((row) => row.split(" "));
    const right = ["benefit 이익", "bother 귀찮게하다", "bury 묻다"].map((row) => row.split(" "));
    const boxes = [box("Day 05 필수 영단어", 100, 20)];
    rows.forEach(([term, ko], i) => boxes.push(box(`${i + 1}`, 50, 100 + i * 60), box(term, 100, 100 + i * 60), box("v.", 400, 100 + i * 60), box(ko, 500, 100 + i * 60)));
    right.forEach(([term, ko], i) => boxes.push(box(`${i + 4}`, 950, 100 + i * 60), box(term, 1000, 100 + i * 60), box(ko, 1400, 100 + i * 60)));
    expect(brief(boxes)).toEqual(["abandon|버리다", "ability|능력", "abroad|해외로", "benefit|이익", "bother|귀찮게 하다", "bury|묻다"]);
  });
  it("사진이 기울어도 옆 줄의 뜻과 섞이지 않는다", () => {
    const boxes = ["가", "나", "다", "라", "마", "바"].flatMap((ko, i) => [
      box(`word${"abcdef"[i]}`, 100, 100 + i * 60), box(`${ko}뜻`, 700, 100 + i * 60 - 36)]);
    expect(brief(boxes)).toEqual(["가", "나", "다", "라", "마", "바"].map((ko, i) => `word${"abcdef"[i]}|${ko}뜻`));
  });
  it("발음 기호와 예문을 뜻과 구분한다", () => {
    const [word] = wordsFromBoxes([
      box("abandon", 100, 100), box("[əbǽndən]", 100, 150), box("v.①버리다②포기하다", 800, 100),
      box("They abandoned the old house.", 800, 150), box("그들은 낡은 집을 버렸다.", 800, 200)]);
    expect(word).toMatchObject({
      term: "abandon", pos: "v.", meanings: ["버리다", "포기하다"],
      example: "They abandoned the old house.", exampleKo: "그들은 낡은 집을 버렸다.", uncertain: false });
  });
  it("한 줄이 통째로 읽혀도 단어, 품사, 뜻을 나눈다", () => {
    expect(wordsFromBoxes([box("12. give up v. 포기하다,그만두다", 100, 100)])[0])
      .toMatchObject({ term: "give up", pos: "v.", meanings: ["포기하다", "그만두다"] });
  });
  it("뜻이 없거나 흐리게 읽힌 단어는 확인하도록 표시한다", () => {
    const words = wordsFromBoxes([box("alpha", 100, 100), box("처음", 700, 100), box("beta", 100, 160, 0.5), box("둘째", 700, 160), box("gamma", 100, 300)]);
    expect(words.map((w) => w.uncertain)).toEqual([false, true, true]);
  });
});

describe("못 읽은 단어", () => {
  it("영단어가 안 읽힌 줄은 앞 단어에 섞지 않고 빈 단어로 남긴다", () => {
    const words = wordsFromBoxes(["alpha|처음", "|둘째", "gamma|셋째", "delta|넷째"].flatMap((row, i) => {
      const [term, ko] = row.split("|");
      return [...(term ? [box(term, 100, 100 + i * 60)] : []), box("n.", 400, 100 + i * 60), box(ko, 700, 100 + i * 60)];
    }));
    expect(words.map((w) => [w.term, w.meanings.join(), w.uncertain])).toEqual(
      [["alpha", "처음", false], ["", "둘째", true], ["gamma", "셋째", false], ["delta", "넷째", false]]);
  });
  it("두 줄로 이어진 뜻은 한 단어의 뜻으로 합친다", () => {
    const words = wordsFromBoxes([box("alpha", 100, 100), box("처음,", 700, 100), box("시작", 700, 145), box("beta", 100, 200), box("둘째", 700, 200), box("gamma", 100, 260), box("셋째", 700, 260)]);
    expect(words.map((w) => w.meanings.join())).toEqual(["처음,시작", "둘째", "셋째"]);
  });
});

describe("spaceKorean", () => {
  it.each([["이용할수있는", "이용할 수 있는"], ["~할여유가 있다", "~할 여유가 있다"], ["영향을미치다", "영향을 미치다"], ["재미있는", "재미있는"], ["실수하다", "실수하다"]])(
    "%s", (read, fixed) => expect(spaceKorean(read)).toBe(fixed));
});

describe("refineWords", () => {
  const dictionary: Dictionary = new Map([["assume", { ko: [["verb", "추정하다, 결론을 내리다"]] }], ["accept", {}], ["tv", {}]]);
  const refine = (term: string, ...meanings: string[]) => {
    const [word] = refineWords([{ id: "1", term, meanings, pos: "", example: "", exampleKo: "", uncertain: false }], dictionary);
    return [word.term, word.meanings.join(), word.uncertain];
  };
  it("띄어쓰기와 대문자를 바로잡는다", () => {
    expect(refine("a ssume", "결론을내리다")).toEqual(["assume", "결론을 내리다", false]);
    expect(refine("Assume", "추정하다")).toEqual(["assume", "추정하다", false]);
    expect(refine("TV", "텔레비전")).toEqual(["TV", "텔레비전", false]);
  });
  it("철자가 이상하면 뜻이 맞을 때만 고치고, 어느 쪽이든 확인하게 한다", () => {
    expect(refine("assurne", "추정하다")).toEqual(["assurne", "추정하다", true]);
    expect(refine("assune", "추정하다")).toEqual(["assume", "추정하다", true]);
    expect(refine("accepl", "받아들이다")).toEqual(["accepl", "받아들이다", true]);
    expect(refine("qzxv", "받아들이다")).toEqual(["qzxv", "받아들이다", true]);
  });
  it("뜻에서 글자가 빠진 것으로 보이면 확인하게 한다", () => {
    expect(refine("assume", "추하다")).toEqual(["assume", "추하다", true]);
    expect(refine("assume", "추정")).toEqual(["assume", "추정", false]);
  });
  it("활용형은 사전에 있는 단어로 본다", () => {
    expect(refine("accepted", "받아들여진")).toEqual(["accepted", "받아들여진", false]);
  });
});
