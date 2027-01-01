"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AiNotice } from "@/components/AiNotice";
import { ClaudeChat } from "@/components/ClaudeChat";
import { errorText, useLoaded } from "@/components/useLoaded";
import { extractFromFile, getAiStatus } from "@/lib/api";
import { wordsFromAnswer } from "@/lib/answers";
import { isSpreadsheet, wordsFromSpreadsheet } from "@/lib/files";
import { extractChatPrompt } from "@/lib/prompts";
import { saveBook } from "@/lib/store";
import type { Word } from "@/lib/types";
import { makeWord, wordsFromText } from "@/lib/words";

type Entry = { file: File; state: "waiting" | "reading" | "done" | "failed"; words: Word[]; message: string };

export default function NewBook() {
  const router = useRouter();
  const [status] = useLoaded(() => getAiStatus().catch(() => null));
  const [title, setTitle] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [text, setText] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // API 키가 있으면 서비스가 사진을 바로 읽고, 없으면 선생님의 Claude 채팅을 거친다.
  const canReadPhotos = Boolean(status?.ready);

  const addFiles = (files: FileList | null) => {
    const added = [...(files ?? [])].map((file): Entry => ({ file, state: "waiting", words: [], message: "" }));
    setEntries((current) => [...current, ...added]);
  };

  async function save(words: Word[]) {
    const now = new Date();
    const id = crypto.randomUUID();
    await saveBook({
      id,
      title: title.trim() || `${now.getMonth() + 1}월 ${now.getDate()}일 단어장`,
      createdAt: now.toISOString(),
      confirmed: false,
      words,
    });
    router.push(`/books/${id}`);
  }

  async function read() {
    setBusy(true);
    setError("");
    const results = entries.map((entry) => ({ ...entry }));
    const update = (index: number, change: Partial<Entry>) => {
      Object.assign(results[index], change);
      setEntries(results.map((entry) => ({ ...entry })));
    };
    const queue = results.map((_, index) => index).filter((index) => results[index].state !== "done");
    const worker = async () => {
      for (let index = queue.shift(); index !== undefined; index = queue.shift()) {
        update(index, { state: "reading", message: "" });
        const { file } = results[index];
        try {
          const words = isSpreadsheet(file) ? await wordsFromSpreadsheet(file) : await extractFromFile(file);
          if (words.length === 0) throw new Error("단어를 찾지 못했어요.");
          update(index, { state: "done", words });
        } catch (failure) {
          update(index, { state: "failed", message: errorText(failure) });
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);

    try {
      // 하나라도 실패하면 멈춰서, 빠진 쪽이 있는 줄 모르고 시험지를 만드는 일을 막는다.
      if (results.every((entry) => entry.state === "done")) {
        const fromClaude = answer.trim() ? wordsFromAnswer(answer) : [];
        await save([...fromClaude, ...results.flatMap((entry) => entry.words), ...wordsFromText(text)]);
        return;
      }
      setError("읽지 못한 파일이 있어요. 다시 시도하거나 목록에서 빼 주세요.");
    } catch (failure) {
      setError(errorText(failure));
    }
    setBusy(false);
  }

  const stateLabel = (entry: Entry) =>
    ({ waiting: "대기", reading: "읽는 중…", done: `${entry.words.length}단어`, failed: entry.message })[entry.state];

  return (
    <>
      <h1>단어장 등록</h1>
      <label className="field">
        <span>이름</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="예: 중2 Day 5" />
      </label>

      {status !== undefined && !canReadPhotos && (
        <section className="card">
          <h2>사진·PDF</h2>
          <ClaudeChat prompt={extractChatPrompt} attach="단어장 사진" answer={answer} onAnswer={setAnswer} />
        </section>
      )}

      <section className="card">
        <h2>{canReadPhotos ? "사진이나 파일" : "엑셀·CSV 파일"}</h2>
        <div className="actions">
          {canReadPhotos && <label className="button file">
            사진 찍기
            <input type="file" accept="image/*" capture="environment" disabled={busy}
              onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
          </label>}
          <label className="button file">
            파일 선택
            <input type="file" multiple disabled={busy} accept={`${canReadPhotos ? "image/*,.pdf," : ""}.xlsx,.xls,.csv,.tsv,.txt`}
              onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
          </label>
        </div>
        {status && <AiNotice status={status} />}
        <ul className="list compact">
          {entries.map((entry, index) => (
            <li key={index}>
              <span className="list-main">{entry.file.name}</span>
              <span className={entry.state === "failed" ? "error" : "muted"}>{stateLabel(entry)}</span>
              <button className="text" disabled={busy} aria-label={`${entry.file.name} 빼기`}
                onClick={() => setEntries(entries.filter((_, i) => i !== index))}>빼기</button>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <label className="field">
          <span>직접 입력하거나 붙여 넣기</span>
          <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)}
            placeholder={"한 줄에 한 단어씩\nabandon 버리다, 포기하다\ngive up 포기하다"} />
        </label>
      </section>

      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button className="button primary" disabled={busy || (entries.length === 0 && !text.trim() && !answer.trim())} onClick={read}>
          {busy ? "읽는 중…" : "단어 목록 만들기"}
        </button>
        <button className="button" disabled={busy}
          onClick={() => save([makeWord()]).catch((failure) => setError(errorText(failure)))}>
          빈 목록으로 시작
        </button>
      </div>
      {busy && canReadPhotos && <p className="muted">사진은 한 장에 1분쯤 걸려요.</p>}
    </>
  );
}
