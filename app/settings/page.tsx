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
    : { key: "무료 방식 (API 키 없음)", passcode: "무료 방식 (서버에 APP_PASSCODE 없음)", ok: "AI (API 키 연결됨)" }[status.missing ?? "ok"];

  return (
    <>
      <h1>설정</h1>
      <section className="card">
        <h2>사진 읽기와 응용문제</h2>
        <p>지금 쓰는 방식: {aiText}</p>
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
      <section className="card">
        <h2>자료 출처</h2>
        <ul className="sources">
          <li>예문: <a href="https://tatoeba.org">Tatoeba</a> (CC BY 2.0 FR), 일부만 골라 빈칸을 넣음</li>
          <li>한국어 뜻: <a href="https://www.npmjs.com/package/@langle/en-ko">@langle/en-ko</a>, 단어 빈도: <a href="https://www.npmjs.com/package/@langle/en">@langle/en</a> (CC BY-SA 4.0), 일부만 골라 씀</li>
          <li>영영풀이: <a href="https://wordnet.princeton.edu">WordNet 3.1</a>, Princeton University</li>
          <li>글자 인식: <a href="https://github.com/PaddlePaddle/PaddleOCR">PaddleOCR</a> (Apache 2.0)</li>
        </ul>
      </section>
    </>
  );
}
