"use client";
import type { Back } from "@/lib/types";

/** 뒷면 문제를 저장된 모양 그대로 고친다. 대괄호 안이 정답이다. */
export function BackEditor({ back, onChange }: { back: Back; onChange: (back: Back) => void }) {
  type ListKey = Exclude<keyof Back, "passage">;
  function set<Key extends ListKey>(key: Key, index: number, change: Partial<Back[Key][number]>) {
    const items = back[key].map((item, i) => (i === index ? { ...item, ...change } : item));
    onChange({ ...back, [key]: items });
  }
  const remove = (key: ListKey, index: number) =>
    onChange({ ...back, [key]: back[key].filter((_, i) => i !== index) });
  const input = (label: string, value: string, change: (value: string) => void) => (
    <input aria-label={label} title={label} lang="en" value={value} onChange={(e) => change(e.target.value)} />
  );
  const row = (key: ListKey, index: number, fields: React.ReactNode) => (
    <li key={index}>
      <div>{fields}</div>
      <button className="text" onClick={() => remove(key, index)} aria-label={`${index + 1}번째 문제 빼기`}>빼기</button>
    </li>
  );

  return (
    <div className="card back-editor">
      <h2>뒷면 고치기</h2>
      <p className="muted">[대괄호] 안이 정답이고, 시험지에는 빈칸으로 나와요. 고친 내용은 자동으로 저장돼요.</p>
      <h3>1. 알맞은 단어 고르기</h3>
      <ul>{back.choice.map((item, index) => row("choice", index, <>
        {input("문장", item.sentence, (sentence) => set("choice", index, { sentence }))}
        <span className="thirds">{item.distractors.map((word, i) => (
          <span key={i}>{input(`오답 보기 ${i + 1}`, word, (value) =>
            set("choice", index, { distractors: item.distractors.map((old, j) => (j === i ? value : old)) }))}</span>
        ))}</span>
      </>))}</ul>
      <h3>2. 문장 완성</h3>
      <ul>{back.fill.map((item, index) => row("fill", index, <>
        {input("문장", item.sentence, (sentence) => set("fill", index, { sentence }))}
        {input("상자에 넣을 단어", item.base, (base) => set("fill", index, { base }))}
      </>))}</ul>
      <h3>3. 영영풀이 연결</h3>
      <ul>{back.match.map((item, index) => row("match", index, <>
        {input("단어", item.term, (term) => set("match", index, { term }))}
        {input("영영풀이", item.definition, (definition) => set("match", index, { definition }))}
      </>))}</ul>
      <h3>4. 함께 쓰는 표현</h3>
      <ul>{back.collocation.map((item, index) => row("collocation", index,
        input("표현", item.phrase, (phrase) => set("collocation", index, { phrase }))))}</ul>
      <h3>5. 단어 형태 바꾸기</h3>
      <ul>{back.formation.map((item, index) => row("formation", index, <>
        {input("문장", item.sentence, (sentence) => set("formation", index, { sentence }))}
        {input("괄호에 보여 줄 단어", item.base, (base) => set("formation", index, { base }))}
      </>))}</ul>
      <h3>6. 글 완성</h3>
      {input("글 제목", back.passage.title, (title) => onChange({ ...back, passage: { ...back.passage, title } }))}
      <textarea aria-label="글" lang="en" rows={6} value={back.passage.text}
        onChange={(e) => onChange({ ...back, passage: { ...back.passage, text: e.target.value } })} />
    </div>
  );
}
