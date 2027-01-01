"use client";
import { useState } from "react";

/** API 키 없이 쓰는 길: 요청문을 선생님의 Claude 채팅에 붙여 넣고 답변을 가져온다. */
export function ClaudeChat({ prompt, attach, answer, onAnswer }: {
  prompt: string; attach?: string; answer: string; onAnswer: (answer: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [blocked, setBlocked] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
    } catch {
      setBlocked(true);
    }
  }

  return (
    <ol className="steps">
      <li>
        <div className="actions">
          <button className="button" onClick={copy}>{copied ? "복사됨" : "요청문 복사"}</button>
          <a className="button" href="https://claude.ai/new" target="_blank" rel="noreferrer">Claude 열기</a>
        </div>
        {blocked && (
          <textarea aria-label="요청문" readOnly rows={4} value={prompt} onFocus={(e) => e.target.select()} />
        )}
      </li>
      <li>{attach ? `요청문과 ${attach}을 함께 보내기` : "요청문 보내기"}</li>
      <li>
        <label className="field">
          <span>답변 붙여 넣기</span>
          <textarea rows={4} value={answer} onChange={(e) => onAnswer(e.target.value)} />
        </label>
      </li>
    </ol>
  );
}
