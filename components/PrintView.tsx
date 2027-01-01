"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PASS_PERCENT, passCount } from "@/lib/sheet";
import { getSheet } from "@/lib/store";
import { sheetTypeLabel, type Question, type Sheet } from "@/lib/types";
import { useLoaded } from "./useLoaded";

type Numbered = { question: Question; number: number };

/** 왼쪽 단을 다 채운 뒤 오른쪽 단으로 넘어가도록 두 개씩 짝짓는다. 한 쪽에 rows줄씩 들어간다. */
function toRows(questions: Question[], rows: number): [Numbered, Numbered | undefined][] {
  const numbered = questions.map((question, index) => ({ question, number: index + 1 }));
  const result: [Numbered, Numbered | undefined][] = [];
  for (let offset = 0; offset < numbered.length; offset += rows * 2) {
    const page = numbered.slice(offset, offset + rows * 2);
    const half = Math.ceil(page.length / 2);
    for (let i = 0; i < half; i++) result.push([page[i], page[half + i]]);
  }
  return result;
}

function Cells({ item, answer }: { item: Numbered | undefined; answer: boolean }) {
  if (!item) return <><td /><td /><td /></>;
  const { question, number } = item;
  return (
    <>
      <td className="q-number">{number}</td>
      <td className="q-prompt" lang={question.kind === "meaning" ? "en" : "ko"}>
        {question.prompt}{question.hint && <small> {question.hint}</small>}
      </td>
      <td className="q-answer">{answer && question.answer}</td>
    </>
  );
}

function Paper({ sheet, answer }: { sheet: Sheet; answer: boolean }) {
  const total = sheet.questions.length;
  return (
    <article className="paper">
      <header className="paper-header">
        <h1>{sheet.title}{answer && " 정답"}</h1>
        <p>{sheetTypeLabel[sheet.type]} · {total}문항 · 통과 {passCount(total)}개 이상 ({PASS_PERCENT}%)</p>
        {!answer && (
          <dl>
            <div><dt>이름</dt><dd /></div>
            <div><dt>날짜</dt><dd /></div>
            <div><dt>점수</dt><dd className="score">/ {total}</dd></div>
          </dl>
        )}
      </header>
      {sheet.type === "cloze" ? (
        <ol className={answer ? "cloze-questions answers" : "cloze-questions"}>
          {sheet.questions.map((question, index) => (
            <li key={index}>
              <span className="q-number">{index + 1}</span>
              <div>
                <p lang="en">{question.prompt}</p>
                <p className="translation">
                  {answer && <strong className="q-answer" lang="en">{question.answer} </strong>}
                  {question.hint}
                </p>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <table className={answer ? "questions answers" : "questions"}>
          <tbody>
            {toRows(sheet.questions, 20).map(([left, right]) => (
              <tr key={left.number}>
                <Cells item={left} answer={answer} />
                <Cells item={right} answer={answer} />
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </article>
  );
}

export function PrintView() {
  const ids = useSearchParams().get("ids") ?? "";
  const [sheets] = useLoaded(
    async () => (await Promise.all(ids.split(",").filter(Boolean).map(getSheet))).filter((sheet) => sheet !== null),
    ids,
  );
  const [withAnswers, setWithAnswers] = useState(true);

  // PDF로 저장할 때 파일 이름이 된다.
  useEffect(() => {
    if (!sheets?.length) return;
    const first = sheets[0];
    document.title = sheets.length === 1 ? `${first.title} ${sheetTypeLabel[first.type]}` : `${first.title} 시험지`;
  }, [sheets]);

  if (!sheets) return null;
  if (sheets.length === 0) return <p className="empty">이 기기에서 시험지를 찾을 수 없어요. <Link href="/">처음으로</Link></p>;
  return (
    <>
      <div className="print-bar no-print">
        <button className="button primary" onClick={() => window.print()}>인쇄 / PDF 저장</button>
        <label className="check">
          <input type="checkbox" checked={withAnswers} onChange={(e) => setWithAnswers(e.target.checked)} />
          <span>정답지도 함께</span>
        </label>
        <p className="muted">PDF로 남기려면 인쇄 창에서 ‘PDF로 저장’을 고르세요.</p>
      </div>
      {sheets.map((sheet) => <Paper key={sheet.id} sheet={sheet} answer={false} />)}
      {withAnswers && sheets.map((sheet) => <Paper key={sheet.id} sheet={sheet} answer />)}
    </>
  );
}
