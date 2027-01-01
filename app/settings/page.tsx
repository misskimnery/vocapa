"use client";
import { useEffect, useState } from "react";
import { errorText, useLoaded } from "@/components/useLoaded";
import { getAiStatus } from "@/lib/api";
import { exportBackup, getPasscode, importBackup, lastBackup, markBackedUp, setPasscode } from "@/lib/store";

export default function Settings() {
  const [status] = useLoaded(() => getAiStatus().catch(() => null));
  const [code, setCode] = useState("");
  const [backedUp, setBackedUp] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    setCode(getPasscode());
    setBackedUp(lastBackup());
  }, []);

  async function download() {
    const url = URL.createObjectURL(new Blob([await exportBackup()], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `단어시험지-백업-${new Date().toLocaleDateString("sv-SE")}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    markBackedUp();
    setBackedUp(lastBackup());
  }

  async function restore(file: File | undefined) {
    if (!file) return;
    try {
      const { books, sheets } = await importBackup(await file.text());
      setMessage(`단어장 ${books}개와 시험지 ${sheets}개를 불러왔어요.`);
    } catch (error) {
      setMessage(errorText(error));
    }
  }

  const aiText = !status
    ? "확인 중"
    : { key: "Claude 채팅으로 직접 (API 키 없음)", passcode: "Claude 채팅으로 직접 (서버에 APP_PASSCODE 없음)", ok: "자동 (API 키 연결됨)" }[status.missing ?? "ok"];

  return (
    <>
      <h1>설정</h1>
      <section className="card">
        <h2>AI 기능</h2>
        <p>사진·PDF 읽기와 뒷면 응용문제 만들기: {aiText}</p>
        {status?.needsPasscode && (
          <label className="field">
            <span>이용 코드</span>
            <input type="password" autoComplete="off" value={code}
              onChange={(e) => { setCode(e.target.value); setPasscode(e.target.value); }} />
          </label>
        )}
      </section>
      <section className="card">
        <h2>백업</h2>
        <p>단어장과 시험지는 지금 이 기기의 브라우저에만 저장돼요. 방문 기록을 지우면 함께 사라질 수 있으니 가끔 백업해 주세요.</p>
        <p className="muted">마지막 백업: {backedUp ? new Date(backedUp).toLocaleString("ko-KR") : "없음"}</p>
        <div className="actions">
          <button className="button" onClick={() => download().catch((error) => setMessage(errorText(error)))}>백업 파일 저장</button>
          <label className="button file">
            백업 불러오기
            <input type="file" accept=".json,application/json"
              onChange={(e) => { restore(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
        </div>
        {message && <p role="status">{message}</p>}
      </section>
    </>
  );
}
