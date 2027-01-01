"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AiNotice } from "@/components/AiNotice";
import { errorText, useLoaded } from "@/components/useLoaded";
import { generateExamples, getAiStatus } from "@/lib/api";
import { clozeFor, hasBlank } from "@/lib/cloze";
import { buildQuestions, PASS_PERCENT, passCount, wordsWithoutCloze } from "@/lib/sheet";
import { getBook, saveBook, saveSheet } from "@/lib/store";
import { levels, sheetTypeLabel, sheetTypes, type Book, type Cloze, type Level, type SheetType, type Word } from "@/lib/types";

const typeHelp: Record<SheetType, string> = {
  meaning: "영단어를 보고 한국어 뜻을 써요",
  term: "한국어 뜻을 보고 영단어를 써요",
  mixed: "두 가지를 섞어요",
  cloze: "예문의 빈칸에 알맞은 형태로 써요",
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export default function NewSheet() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [loaded] = useLoaded(() => getBook(id), id);
  const [status] = useLoaded(() => getAiStatus().catch(() => null));
  const [book, setBook] = useState<Book>();
  const [title, setTitle] = useState("");
  const [types, setTypes] = useState<SheetType[]>(["meaning"]);
  // 입력하는 동안 칸을 비울 수 있도록 글자로 들고 있다가 쓸 때 숫자로 바꾼다.
  const [from, setFrom] = useState("1");
  const [to, setTo] = useState("");
  const [count, setCount] = useState("");
  const [shuffle, setShuffle] = useState(true);
  const [meaningPercent, setMeaningPercent] = useState(50);
  const [firstLetterHint, setFirstLetterHint] = useState(true);
  const [level, setLevel] = useState<Level>("중등");
  const [writing, setWriting] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");

  useEffect(() => {
    if (!loaded) return;
    setBook(loaded);
    setTitle(loaded.title);
    setTo(String(loaded.words.length));
  }, [loaded]);

  if (loaded === undefined) return null;
  if (loaded === null) return <p className="empty">이 기기에서 단어장을 찾을 수 없어요. <Link href="/">처음으로</Link></p>;
  if (!book) return null;
  if (!book.confirmed) {
    return <p className="empty">단어 목록을 먼저 확정해 주세요. <Link href={`/books/${id}`}>단어 확인하기</Link></p>;
  }

  const total = book.words.length;
  const start = clamp(Number(from) || 1, 1, total);
  const end = clamp(Number(to) || total, start, total);
  const words = book.words.slice(start - 1, end);
  const questionCount = clamp(Number(count) || words.length, 1, words.length);
  const needsCloze = types.includes("cloze");
  const missing = needsCloze ? wordsWithoutCloze(words) : [];

  async function setClozes(clozes: Map<string, Cloze>) {
    // AI가 답하는 사이에 고친 예문을 덮어쓰지 않도록 저장된 최신 단어장에 더한다.
    const latest = (await getBook(id)) ?? book!;
    const next = {
      ...latest,
      words: latest.words.map((word) => (clozes.has(word.id) ? { ...word, cloze: clozes.get(word.id) } : word)),
    };
    setBook(next);
    await saveBook(next);
  }

  async function write(targets: Word[]) {
    setError("");
    setWriting(new Set(targets.map((word) => word.id)));
    try {
      const clozes = await generateExamples(targets, level);
      await setClozes(clozes);
      if (clozes.size < targets.length) {
        setError(`${targets.length - clozes.size}개는 예문을 만들지 못했어요. 다시 만들거나 직접 써 주세요.`);
      }
    } catch (failure) {
      setError(errorText(failure));
    }
    setWriting(new Set());
  }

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
          createdAt: new Date().toISOString(),
          questions: buildQuestions({ type, words, count: questionCount, shuffle, meaningPercent, firstLetterHint }),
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
        <legend>종류 (여러 개 선택할 수 있어요)</legend>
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
      </fieldset>

      <fieldset className="card">
        <legend>문항</legend>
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
      </fieldset>

      {needsCloze && (
        <section className="card">
          <h2>빈칸 예문</h2>
          <p className="muted">빈칸이 될 부분을 [대괄호]로 감싸 주세요. 인쇄하기 전에 한 번 읽어 보세요.</p>
          {status && <AiNotice status={status} feature="AI 예문 기능" />}
          <div className="actions">
            <label>수준{" "}
              <select value={level} onChange={(e) => setLevel(e.target.value as Level)}>
                {levels.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <button className="button" disabled={!status?.ready || writing.size > 0 || missing.length === 0}
              onClick={() => write(missing)}>
              {writing.size > 0 ? "만드는 중…" : `없는 예문 만들기 (${missing.length})`}
            </button>
            <button className="button" disabled={!status?.ready || writing.size > 0}
              onClick={() => {
                if (confirm(`예문 ${words.length}개를 모두 새로 만들까요? 지금 예문은 사라져요.`)) write(words);
              }}>
              모두 새로 만들기
            </button>
          </div>
          <label className="check">
            <input type="checkbox" checked={firstLetterHint} onChange={(e) => setFirstLetterHint(e.target.checked)} />
            <span>빈칸에 첫 글자 보여 주기 (답이 하나로 좁혀져요)</span>
          </label>
          <ul className="clozes">
            {words.map((word) => {
              const cloze = clozeFor(word) ?? { sentence: "", translation: "" };
              const change = (part: Partial<Cloze>) =>
                setClozes(new Map([[word.id, { ...cloze, ...part }]])).catch((failure) => setError(errorText(failure)));
              return (
                <li key={word.id} className={hasBlank(cloze.sentence) ? "" : "flagged"}>
                  <div className="cloze-head">
                    <strong>{word.term}</strong> <span className="muted">{word.meanings.join(", ")}</span>
                    <button className="text" disabled={!status?.ready || writing.size > 0} onClick={() => write([word])}
                      aria-label={`${word.term} 예문 다시 만들기`}>
                      {writing.has(word.id) ? "만드는 중…" : "다시 만들기"}
                    </button>
                  </div>
                  <LocalInput label={`${word.term} 예문`} lang="en" value={cloze.sentence} disabled={writing.has(word.id)}
                    placeholder="She [abandoned] the plan." onCommit={(sentence) => change({ sentence })} />
                  <LocalInput label={`${word.term} 해석`} value={cloze.translation} disabled={writing.has(word.id)}
                    placeholder="해석" onCommit={(translation) => change({ translation })} />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="sticky-actions">
        {error && <p className="error" role="alert">{error}</p>}
        {missing.length > 0 && <p className="muted">빈칸 예문이 없는 단어가 {missing.length}개 있어요.</p>}
        <button className="button primary" disabled={types.length === 0 || missing.length > 0 || writing.size > 0} onClick={create}>
          시험지 만들기
        </button>
      </div>
    </>
  );
}

/** 글자를 칠 때마다 저장하면 입력이 밀리므로 화면 값은 따로 두고 저장만 맡긴다. */
function LocalInput({ label, value, onCommit, ...rest }: {
  label: string; value: string; onCommit: (value: string) => void;
  lang?: string; placeholder?: string; disabled?: boolean;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <input aria-label={label} {...rest} value={text}
      onChange={(e) => { setText(e.target.value); onCommit(e.target.value); }} />
  );
}
