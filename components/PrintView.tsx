"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { backFromAnswer } from "@/lib/answers";
import { generateBack, getAiStatus } from "@/lib/api";
import { splitBlanks } from "@/lib/back";
import { backChatPrompt } from "@/lib/prompts";
import { getSheet, saveSheet } from "@/lib/store";
import { sheetTypeLabel, type Back, type Sheet } from "@/lib/types";
import { AiNotice } from "./AiNotice";
import { BackEditor } from "./BackEditor";
import { ClaudeChat } from "./ClaudeChat";
import { AnswerPages, QuestionPages } from "./SheetPages";
import { errorText, useLoaded } from "./useLoaded";

/** 고치다가 대괄호를 지운 문장. 정답이 그대로 인쇄되므로 인쇄 전에 알린다. */
function brokenItems(back: Back): number {
  const texts = [...back.choice, ...back.fill, ...back.formation].map((item) => item.sentence)
    .concat(back.collocation.map((item) => item.phrase));
  return texts.filter((text) => splitBlanks(text).answers.length !== 1).length;
}

export function PrintView() {
  const ids = useSearchParams().get("ids") ?? "";
  const [sheets, , setSheets] = useLoaded(
    async () => (await Promise.all(ids.split(",").filter(Boolean).map(getSheet))).filter((sheet) => sheet !== null),
    ids,
  );
  const [status] = useLoaded(() => getAiStatus().catch(() => null));
  const [withAnswers, setWithAnswers] = useState(true);
  const [editing, setEditing] = useState(false);
  const [redoing, setRedoing] = useState(false);
  const [answer, setAnswer] = useState("");
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState("");
  const started = useRef("");

  // 함께 만든 시험지는 단어가 같으므로 뒷면도 같은 문제를 쓴다.
  async function setBack(targets: Sheet[], back: Back) {
    const next = targets.map((sheet) => (sheet.back === undefined ? sheet : { ...sheet, back }));
    setSheets(next);
    for (const sheet of next) await saveSheet(sheet);
  }

  async function write(targets: Sheet[]) {
    setWriting(true);
    setError("");
    try {
      const source = targets.find((sheet) => sheet.back !== undefined)!;
      await setBack(targets, await generateBack(source.questions, source.level));
    } catch (failure) {
      setError(errorText(failure));
    }
    setWriting(false);
  }

  async function applyAnswer(targets: Sheet[]) {
    setError("");
    try {
      await setBack(targets, backFromAnswer(answer));
      setAnswer("");
      setRedoing(false);
    } catch (failure) {
      setError(errorText(failure));
    }
  }

  useEffect(() => {
    if (!sheets?.length) return;
    // PDF로 저장할 때 파일 이름이 된다.
    document.title = sheets.length === 1 ? `${sheets[0].title} ${sheetTypeLabel[sheets[0].type]}` : `${sheets[0].title} 시험지`;
    if (status?.ready && started.current !== ids && sheets.some((sheet) => sheet.back === null)) {
      started.current = ids;
      void write(sheets);
    }
  });

  if (!sheets) return null;
  if (sheets.length === 0) return <p className="empty">이 기기에서 시험지를 찾을 수 없어요. <Link href="/">처음으로</Link></p>;

  const source = sheets.find((sheet) => sheet.back !== undefined);
  const pending = sheets.some((sheet) => sheet.back === null);
  const back = sheets.find((sheet) => sheet.back)?.back;
  const broken = back ? brokenItems(back) : 0;
  return (
    <>
      <div className="no-print">
        <div className="print-bar">
          <button className="button primary" disabled={writing} onClick={() => window.print()}>
            {writing ? "뒷면 만드는 중…" : pending ? "앞면만 인쇄" : "인쇄 / PDF 저장"}
          </button>
          {pending && status?.ready && !writing && <button className="button" onClick={() => write(sheets)}>뒷면 만들기</button>}
          {back && <button className="button" disabled={writing} onClick={() => setEditing(!editing)}>{editing ? "고치기 마침" : "뒷면 고치기"}</button>}
          {back && (
            <button className="button" disabled={writing} onClick={() => {
              if (!status?.ready) setRedoing(!redoing);
              else if (confirm("뒷면 문제를 모두 새로 만들까요? 지금 문제와 고친 내용은 사라져요.")) void write(sheets);
            }}>뒷면 다시 만들기</button>
          )}
          <label className="check">
            <input type="checkbox" checked={withAnswers} onChange={(e) => setWithAnswers(e.target.checked)} />
            <span>정답지도 함께</span>
          </label>
        </div>
        {writing && <p className="notice" role="status">응용문제를 만드는 중이에요. 1분쯤 걸려요.</p>}
        {status && <AiNotice status={status} />}
        {source && status !== undefined && !status?.ready && (pending || redoing) && (
          <section className="card">
            <h2>뒷면 응용문제</h2>
            <ClaudeChat prompt={backChatPrompt(source.questions, source.level)} answer={answer} onAnswer={setAnswer} />
            <button className="button primary" disabled={!answer.trim()} onClick={() => applyAnswer(sheets)}>뒷면에 넣기</button>
          </section>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        {broken > 0 && <p className="notice">정답 표시가 잘못된 문장이 {broken}개 있어요. 문장마다 [대괄호]를 한 번씩 넣어 주세요.</p>}
        {back && <p className="muted">인쇄 창에서 ‘양면 인쇄’를 켜면 한 장에 앞뒤로 나와요.</p>}
        {editing && back && (
          <BackEditor back={back} onChange={(next) => setBack(sheets, next).catch((failure) => setError(errorText(failure)))} />
        )}
      </div>
      {sheets.map((sheet) => <QuestionPages key={sheet.id} sheet={sheet} />)}
      {withAnswers && sheets.map((sheet) => <AnswerPages key={sheet.id} sheet={sheet} />)}
    </>
  );
}
