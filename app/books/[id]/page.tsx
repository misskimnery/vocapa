"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { errorText, useLoaded } from "@/components/useLoaded";
import { getBook, saveBook } from "@/lib/store";
import type { Book, Word } from "@/lib/types";
import { bookProblems, duplicateTerms, makeWord, splitMeanings } from "@/lib/words";

function WordRow({ word, number, onChange, onRemove }: {
  word: Word; number: number; onChange: (change: Partial<Word>) => void; onRemove: () => void;
}) {
  const [meaningText, setMeaningText] = useState(word.meanings.join(", "));
  const incomplete = !word.term.trim() || word.meanings.length === 0;
  return (
    <li className={word.uncertain || incomplete ? "word flagged" : "word"}>
      <span className="word-number">{number}</span>
      <input className="word-term" aria-label={`${number}번 영단어`} placeholder="영단어" lang="en"
        autoCapitalize="none" spellCheck value={word.term}
        // 영단어가 바뀌면 예전 단어로 만든 빈칸 예문은 더 이상 맞지 않는다.
        onChange={(e) => onChange({ term: e.target.value, cloze: undefined })} />
      <input className="word-meaning" aria-label={`${number}번 뜻`} placeholder="뜻 (여러 개는 쉼표로)"
        value={meaningText}
        onChange={(e) => { setMeaningText(e.target.value); onChange({ meanings: splitMeanings(e.target.value) }); }} />
      <input className="word-pos" aria-label={`${number}번 품사`} placeholder="품사"
        value={word.pos} onChange={(e) => onChange({ pos: e.target.value })} />
      <div className="word-actions">
        {word.uncertain && !incomplete && (
          <button className="button small warn" onClick={() => onChange({ uncertain: false })}>맞아요</button>
        )}
        <button className="text" aria-label={`${number}번 ${word.term} 삭제`} onClick={onRemove}>삭제</button>
      </div>
      <details>
        <summary>{word.example ? `예문: ${word.example}` : "예문 추가"}</summary>
        <input aria-label={`${number}번 예문`} placeholder="영어 예문" lang="en" value={word.example}
          onChange={(e) => onChange({ example: e.target.value, cloze: undefined })} />
        <input aria-label={`${number}번 예문 해석`} placeholder="해석" value={word.exampleKo}
          onChange={(e) => onChange({ exampleKo: e.target.value, cloze: undefined })} />
      </details>
    </li>
  );
}

export default function BookPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [loaded] = useLoaded(() => getBook(id), id);
  const [book, setBook] = useState<Book>();
  const [message, setMessage] = useState<string[]>([]);
  // 확인할 단어를 위에 모아 보여 주되, 고치는 동안 줄이 움직이지 않도록 처음에 정한 묶음을 유지한다.
  const [flagged, setFlagged] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!loaded) return;
    setBook(loaded);
    setFlagged(new Set(loaded.words.filter((word) => word.uncertain).map((word) => word.id)));
  }, [loaded]);

  if (loaded === undefined) return null;
  if (loaded === null) return <p className="empty">이 기기에서 단어장을 찾을 수 없어요. <Link href="/">처음으로</Link></p>;
  if (!book) return null;

  // 단어를 고치면 다시 확정해야 시험지에 쓸 수 있다.
  const update = (change: Partial<Book>) => {
    const next = { ...book, ...change, confirmed: change.words ? false : (change.confirmed ?? book.confirmed) };
    setBook(next);
    setMessage([]);
    saveBook(next).catch((error) => setMessage([errorText(error)]));
  };
  const changeWord = (wordId: string, change: Partial<Word>) =>
    update({ words: book.words.map((word) => (word.id === wordId ? { ...word, ...change } : word)) });

  async function confirmBook() {
    // 아무것도 쓰지 않은 줄은 조용히 뺀다.
    const words = book!.words.filter((word) => word.term.trim() || word.meanings.length > 0);
    const problems = bookProblems(words);
    if (problems.length > 0) return setMessage(problems);
    try {
      await saveBook({ ...book!, words, confirmed: true });
      router.push(`/books/${id}/sheets/new`);
    } catch (error) {
      setMessage([errorText(error)]);
    }
  }

  const numbered = book.words.map((word, index) => ({ word, number: index + 1 }));
  const rows = (items: typeof numbered) => (
    <ul className="words">
      {items.map(({ word, number }) => (
        <WordRow key={word.id} word={word} number={number}
          onChange={(change) => changeWord(word.id, change)}
          onRemove={() => update({ words: book.words.filter((item) => item.id !== word.id) })} />
      ))}
    </ul>
  );
  const first = numbered.filter(({ word }) => flagged.has(word.id));
  const duplicates = duplicateTerms(book.words);

  return (
    <>
      <label className="field">
        <span>단어장 이름</span>
        <input value={book.title} onChange={(e) => update({ title: e.target.value })} />
      </label>
      <p className="muted">
        {book.words.length}단어 · {book.confirmed ? "확정됨" : "확인 중"} · 고친 내용은 자동으로 저장돼요.
      </p>
      {duplicates.length > 0 && <p className="notice">두 번 이상 들어간 단어: {duplicates.join(", ")}</p>}
      {first.length > 0 && (
        <>
          <h2>먼저 확인할 단어</h2>
          <p className="muted">읽기 어려웠던 단어예요. 원본과 비교해 고친 뒤 ‘맞아요’를 눌러 주세요.</p>
          {rows(first)}
          <h2>나머지 단어</h2>
        </>
      )}
      {rows(numbered.filter(({ word }) => !flagged.has(word.id)))}
      <button className="button" onClick={() => update({ words: [...book.words, makeWord()] })}>단어 추가</button>
      <div className="sticky-actions">
        {message.length > 0 && <div className="error" role="alert">{message.map((line) => <p key={line}>{line}</p>)}</div>}
        {book.confirmed ? (
          <Link className="button primary" href={`/books/${id}/sheets/new`}>시험지 만들기</Link>
        ) : (
          <button className="button primary" onClick={confirmBook}>확정하고 시험지 만들기</button>
        )}
      </div>
    </>
  );
}
