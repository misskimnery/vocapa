"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AiNotice } from "@/components/AiNotice";
import { errorText, useLoaded } from "@/components/useLoaded";
import { getAiStatus } from "@/lib/api";
import { MIN_BACK_WORDS } from "@/lib/limits";
import { buildQuestions, FRONT_PAGE_SIZE, PASS_PERCENT, passCount } from "@/lib/sheet";
import { getBook, saveSheet } from "@/lib/store";
import { levels, sheetTypeLabel, sheetTypes, type Level, type SheetType } from "@/lib/types";

const typeHelp: Record<SheetType, string> = {
  meaning: "영단어를 보고 한국어 뜻을 써요",
  term: "한국어 뜻을 보고 영단어를 써요",
  mixed: "두 가지를 한 장에 나누어 넣어요",
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export default function NewSheet() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [book] = useLoaded(() => getBook(id), id);
  const [status] = useLoaded(() => getAiStatus().catch(() => null));
  const [title, setTitle] = useState("");
  const [types, setTypes] = useState<SheetType[]>(["meaning"]);
  // 입력하는 동안 칸을 비울 수 있도록 글자로 들고 있다가 쓸 때 숫자로 바꾼다.
  const [from, setFrom] = useState("1");
  const [to, setTo] = useState("");
  const [count, setCount] = useState("");
  const [shuffle, setShuffle] = useState(true);
  const [meaningPercent, setMeaningPercent] = useState(50);
  const [withBack, setWithBack] = useState(true);
  const [level, setLevel] = useState<Level>("중등");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!book) return;
    setTitle(book.title);
    setTo(String(book.words.length));
  }, [book]);

  if (book === undefined) return null;
  if (book === null) return <p className="empty">이 기기에서 단어장을 찾을 수 없어요. <Link href="/">처음으로</Link></p>;
  if (!book.confirmed) {
    return <p className="empty">단어 목록을 먼저 확정해 주세요. <Link href={`/books/${id}`}>단어 확인하기</Link></p>;
  }

  const total = book.words.length;
  const start = clamp(Number(from) || 1, 1, total);
  const end = clamp(Number(to) || total, start, total);
  const words = book.words.slice(start - 1, end);
  const questionCount = clamp(Number(count) || words.length, 1, words.length);
  const canHaveBack = Boolean(status?.ready) && questionCount >= MIN_BACK_WORDS;

  async function create() {
    setError("");
    try {
      const ids: string[] = [];
      for (const type of sheetTypes.filter((item) => types.includes(item))) {
        const sheetId = crypto.randomUUID();
        await saveSheet({
          id: sheetId,
          bookId: id,
          title: title.trim() || book!.title,
          type,
          level,
          createdAt: new Date().toISOString(),
          questions: buildQuestions({ type, words, count: questionCount, shuffle, meaningPercent }),
          back: withBack && canHaveBack ? null : undefined,
        });
        ids.push(sheetId);
      }
      router.push(`/sheets?ids=${ids.join(",")}`);
    } catch (failure) {
      setError(errorText(failure));
    }
  }

  return (
    <>
      <h1>시험지 만들기</h1>
      <label className="field">
        <span>시험지 제목</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>

      <fieldset className="card">
        <legend>앞면 (여러 개 고르면 종류마다 한 장씩 만들어요)</legend>
        {sheetTypes.map((type) => (
          <label key={type} className="check">
            <input type="checkbox" checked={types.includes(type)}
              onChange={(e) => setTypes(e.target.checked ? [...types, type] : types.filter((item) => item !== type))} />
            <span><strong>{sheetTypeLabel[type]}</strong> {typeHelp[type]}</span>
          </label>
        ))}
        {types.includes("mixed") && (
          <label className="field">
            <span>복합 비율: 뜻 쓰기 {meaningPercent}% · 영단어 쓰기 {100 - meaningPercent}%</span>
            <input type="range" min={10} max={90} step={10} value={meaningPercent}
              onChange={(e) => setMeaningPercent(Number(e.target.value))} />
          </label>
        )}
        <div className="numbers">
          <label className="field"><span>시작 번호</span>
            <input type="number" inputMode="numeric" min={1} max={total} value={from}
              onChange={(e) => setFrom(e.target.value)} onBlur={() => setFrom(String(start))} /></label>
          <label className="field"><span>끝 번호</span>
            <input type="number" inputMode="numeric" min={1} max={total} value={to}
              onChange={(e) => setTo(e.target.value)} onBlur={() => setTo(String(end))} /></label>
          <label className="field"><span>문항 수</span>
            <input type="number" inputMode="numeric" min={1} max={words.length} value={count}
              placeholder={`전체 ${words.length}`} onChange={(e) => setCount(e.target.value)}
              onBlur={() => count && setCount(String(questionCount))} /></label>
        </div>
        <label className="check">
          <input type="checkbox" checked={shuffle} onChange={(e) => setShuffle(e.target.checked)} />
          <span>순서 섞기</span>
        </label>
        <p className="muted">{questionCount}문항 중 {passCount(questionCount)}개 이상 맞히면 통과예요 ({PASS_PERCENT}%).</p>
        {questionCount > FRONT_PAGE_SIZE && (
          <p className="notice">{FRONT_PAGE_SIZE}문항이 넘으면 앞면이 여러 쪽으로 나뉘어요.</p>
        )}
      </fieldset>

      <fieldset className="card">
        <legend>뒷면</legend>
        <label className="check">
          <input type="checkbox" checked={withBack && canHaveBack} disabled={!canHaveBack}
            onChange={(e) => setWithBack(e.target.checked)} />
          <span><strong>응용문제 넣기</strong> AI가 이 단어들로 여섯 가지 유형의 문제를 만들어요</span>
        </label>
        {status && <AiNotice status={status} feature="응용문제 만들기 기능" />}
        {questionCount < MIN_BACK_WORDS && <p className="muted">단어가 {MIN_BACK_WORDS}개 이상일 때 넣을 수 있어요.</p>}
        {withBack && canHaveBack && (
          <label>수준{" "}
            <select value={level} onChange={(e) => setLevel(e.target.value as Level)}>
              {levels.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
        )}
      </fieldset>

      <div className="sticky-actions">
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button primary" disabled={types.length === 0} onClick={create}>시험지 만들기</button>
      </div>
    </>
  );
}
