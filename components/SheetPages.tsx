"use client";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { answerOf, countBack, splitBlanks, stableShuffle } from "@/lib/back";
import { FRONT_PAGE_SIZE, PASS_PERCENT, passCount } from "@/lib/sheet";
import { sheetTypeLabel, type Back, type Question, type Sheet } from "@/lib/types";

const letters = "ABCDEFGHIJ";

/** 내용이 길어 한 쪽을 넘으면 들어갈 때까지 글자를 조금씩 줄인다. 앞뒤 면이 어긋나지 않게 하기 위해서다. */
function Page({ children }: { children: ReactNode }) {
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    let cancelled = false;
    const fit = () => {
      const element = body.current;
      if (cancelled || !element) return;
      const page = element.parentElement!;
      for (let size = 100; size >= 60; size -= 2) {
        element.style.zoom = `${size}%`;
        if (page.scrollHeight <= page.clientHeight) break;
      }
    };
    fit();
    document.fonts.ready.then(fit);
    return () => { cancelled = true; };
  });
  return <article className="page"><div className="page-body" ref={body}>{children}</div></article>;
}

function Masthead({ sheet, subtitle, scores }: { sheet: Sheet; subtitle: string; scores?: [string, number][] }) {
  return (
    <header className="masthead">
      <div className="masthead-title">
        <h1>{sheet.title}</h1>
        <p>{subtitle}</p>
      </div>
      {scores && (
        <dl>
          <div><dt>날짜</dt><dd /></div>
          {scores.map(([label, total]) => <div key={label}><dt>{label}</dt><dd>/ {total}</dd></div>)}
        </dl>
      )}
    </header>
  );
}

function Section({ number, title, help, children }: { number: number; title: string; help?: string; children: ReactNode }) {
  return (
    <section className="section">
      <h2><span>{number}</span>{title}</h2>
      <div className="section-body">
        {help && <p className="help">{help}</p>}
        {children}
      </div>
    </section>
  );
}

const frontTitle = { meaning: "영단어의 뜻을 쓰세요", term: "뜻에 맞는 영단어를 쓰세요" };

function WordTable({ questions, first, rowHeight, answers }: {
  questions: Question[]; first: number; rowHeight: string; answers?: boolean;
}) {
  const half = Math.ceil(questions.length / 2);
  return (
    <div className="word-columns">
      {[questions.slice(0, half), questions.slice(half)].map((column, side) => (
        <ol key={side}>
          {column.map((question, index) => (
            <li key={index} style={{ minHeight: rowHeight }}>
              <b>{first + index + side * half}</b>
              <span className={question.kind === "meaning" ? "prompt en" : "prompt"}>
                {question.kind === "meaning" ? question.term : question.meaning}
                {question.pos && <small> {question.pos}</small>}
              </span>
              <span className="write">{answers && (question.kind === "meaning" ? question.meaning : question.term)}</span>
            </li>
          ))}
        </ol>
      ))}
    </div>
  );
}

function groupsOf(questions: Question[], offset: number) {
  return (["meaning", "term"] as const)
    .map((kind) => ({
      kind,
      questions: questions.filter((question) => question.kind === kind),
      first: offset + 1 + questions.findIndex((question) => question.kind === kind),
    }))
    .filter((group) => group.questions.length > 0);
}

function FrontPages({ sheet }: { sheet: Sheet }) {
  const total = sheet.questions.length;
  const pages: Question[][] = [];
  for (let i = 0; i < total; i += FRONT_PAGE_SIZE) pages.push(sheet.questions.slice(i, i + FRONT_PAGE_SIZE));
  const scores: [string, number][] = sheet.back
    ? [["앞면 점수", total], ["뒷면 점수", countBack(sheet.back)]]
    : [["점수", total]];
  return pages.map((questions, page) => {
    const groups = groupsOf(questions, page * FRONT_PAGE_SIZE);
    const rows = groups.reduce((sum, group) => sum + Math.ceil(group.questions.length / 2), 0);
    const rowHeight = `${Math.min(11.5, (237 - groups.length * 16) / rows).toFixed(2)}mm`;
    return (
      <Page key={page}>
        <Masthead sheet={sheet} subtitle={`Vocabulary Test · ${sheetTypeLabel[sheet.type]}`} scores={page === 0 ? scores : undefined} />
        {groups.map((group, index) => (
          <Section key={group.kind} number={index + 1} title={frontTitle[group.kind]}>
            <WordTable questions={group.questions} first={group.first} rowHeight={rowHeight} />
          </Section>
        ))}
        <footer className="banner">
          <p>{total}문항 중 <strong>{passCount(total)}개 이상</strong> 맞히면 통과 ({PASS_PERCENT}%)</p>
          {sheet.back && <p>뒷면에 응용문제가 있어요</p>}
        </footer>
      </Page>
    );
  });
}

function Blanks({ text, numbers }: { text: string; numbers?: number }) {
  const { pieces } = splitBlanks(text);
  return pieces.map((piece, index) => (
    <span key={index}>
      {index > 0 && (
        <>{numbers !== undefined && <b>({numbers + index - 1})</b>}<i className="blank" /></>
      )}
      {piece}
    </span>
  ));
}

const WordBox = ({ words }: { words: string[] }) => (
  <p className="word-box">{words.map((word) => <span key={word}>{word}</span>)}</p>
);

/** 뒷면 각 유형의 첫 번호와 섞은 보기. 문제지와 정답지가 같은 값을 쓴다. */
function layoutBack(back: Back, seed: string) {
  let next = 1;
  const take = (count: number) => { const first = next; next += count; return first; };
  const definitions = stableShuffle(back.match.map((item) => item.definition), `${seed}match`);
  const passageAnswers = splitBlanks(back.passage.text).answers;
  return {
    choice: {
      first: take(back.choice.length),
      options: back.choice.map((item) =>
        stableShuffle([answerOf(item.sentence), ...item.distractors], `${seed}${item.sentence}`)),
    },
    fill: { first: take(back.fill.length), box: stableShuffle(back.fill.map((item) => item.base), `${seed}fill`) },
    match: { first: take(back.match.length), definitions },
    collocation: {
      first: take(back.collocation.length),
      box: stableShuffle(back.collocation.map((item) => answerOf(item.phrase)), `${seed}collocation`),
    },
    formation: { first: take(back.formation.length) },
    passage: { first: take(passageAnswers.length), box: stableShuffle(passageAnswers, `${seed}passage`), answers: passageAnswers },
  };
}

function BackPage({ sheet, back }: { sheet: Sheet; back: Back }) {
  const layout = layoutBack(back, sheet.id);
  const sections: { title: string; help: string; show: boolean; body: ReactNode }[] = [
    {
      title: "Choose the correct word", help: "문장에 가장 알맞은 단어를 고르세요.", show: back.choice.length > 0,
      body: (
        <ol className="items">
          {back.choice.map((item, index) => (
            <li key={index}>
              <b>{layout.choice.first + index}.</b>
              <div>
                <Blanks text={item.sentence} />
                <p className="options">
                  {layout.choice.options[index].map((option, i) => <span key={option}>{letters[i]}) {option}</span>)}
                </p>
              </div>
            </li>
          ))}
        </ol>
      ),
    },
    {
      title: "Complete the sentences", help: "상자의 단어를 한 번씩 쓰세요. 필요하면 형태를 바꾸세요.", show: back.fill.length > 0,
      body: (
        <>
          <WordBox words={layout.fill.box} />
          <ol className="items">
            {back.fill.map((item, index) => (
              <li key={index}><b>{layout.fill.first + index}.</b><div><Blanks text={item.sentence} /></div></li>
            ))}
          </ol>
        </>
      ),
    },
    {
      title: "Match the words", help: "단어에 맞는 영영풀이의 기호를 쓰세요.", show: back.match.length > 0,
      body: (
        <div className="match">
          <ol className="items">
            {back.match.map((item, index) => (
              <li key={index}><b>{layout.match.first + index}.</b><div className="match-term">{item.term}<i className="blank short" /></div></li>
            ))}
          </ol>
          <ol className="items">
            {layout.match.definitions.map((definition, index) => (
              <li key={index}><span>{letters[index]}.</span><div>{definition}</div></li>
            ))}
          </ol>
        </div>
      ),
    },
    {
      title: "Complete the collocations", help: "상자의 단어를 넣어 표현을 완성하세요.", show: back.collocation.length > 0,
      body: (
        <>
          <WordBox words={layout.collocation.box} />
          <ol className="items">
            {back.collocation.map((item, index) => (
              <li key={index}><b>{layout.collocation.first + index}.</b><div><Blanks text={item.phrase} /></div></li>
            ))}
          </ol>
        </>
      ),
    },
    {
      title: "Word formation", help: "괄호 안의 단어를 알맞은 형태로 바꿔 쓰세요.", show: back.formation.length > 0,
      body: (
        <ol className="items">
          {back.formation.map((item, index) => {
            const { pieces } = splitBlanks(item.sentence);
            return (
              <li key={index}>
                <b>{layout.formation.first + index}.</b>
                <div>{pieces[0]}<i className="blank" /> ({item.base}){pieces.slice(1).join("")}</div>
              </li>
            );
          })}
        </ol>
      ),
    },
    {
      title: "Complete the text", help: "상자의 단어를 넣어 글을 완성하세요.", show: layout.passage.answers.length > 0,
      body: (
        <>
          <WordBox words={layout.passage.box} />
          <div className="passage">
            <h3>{back.passage.title}</h3>
            <p><Blanks text={back.passage.text} numbers={layout.passage.first} /></p>
          </div>
        </>
      ),
    },
  ];
  return (
    <Page>
      <Masthead sheet={sheet} subtitle="Use the words in context" />
      <div className="section-grid" lang="en">
        {sections.filter((section) => section.show).map((section, index) => (
          <Section key={section.title} number={index + 1} title={section.title} help={section.help}>{section.body}</Section>
        ))}
      </div>
      <footer className="banner quote">
        <p lang="en">Little by little, a little becomes a lot.</p>
        <p>조금씩 쌓이면 큰 실력이 돼요</p>
      </footer>
    </Page>
  );
}

function backAnswers(back: Back, seed: string): [string, number, string[]][] {
  const layout = layoutBack(back, seed);
  const letter = (items: string[], answer: string) => letters[items.indexOf(answer)] ?? "?";
  const all: [string, number, string[]][] = [
    ["Choose the correct word", layout.choice.first, back.choice.map((item, index) => {
      const answer = answerOf(item.sentence);
      return `${letter(layout.choice.options[index], answer)}) ${answer}`;
    })],
    ["Complete the sentences", layout.fill.first, back.fill.map((item) => answerOf(item.sentence))],
    ["Match the words", layout.match.first, back.match.map((item) => `${letter(layout.match.definitions, item.definition)} (${item.term})`)],
    ["Complete the collocations", layout.collocation.first, back.collocation.map((item) => answerOf(item.phrase))],
    ["Word formation", layout.formation.first, back.formation.map((item) => answerOf(item.sentence))],
    ["Complete the text", layout.passage.first, layout.passage.answers],
  ];
  return all.filter(([, , answers]) => answers.length > 0);
}

export function QuestionPages({ sheet }: { sheet: Sheet }) {
  return <>{FrontPages({ sheet })}{sheet.back && <BackPage sheet={sheet} back={sheet.back} />}</>;
}

export function AnswerPages({ sheet }: { sheet: Sheet }) {
  return (
    <>
      {Array.from({ length: Math.ceil(sheet.questions.length / FRONT_PAGE_SIZE) }, (_, page) => (
        <Page key={page}>
          <Masthead sheet={sheet} subtitle={`정답 · 앞면 ${sheetTypeLabel[sheet.type]}`} />
          {groupsOf(sheet.questions.slice(page * FRONT_PAGE_SIZE, (page + 1) * FRONT_PAGE_SIZE), page * FRONT_PAGE_SIZE)
            .map((group, index) => (
              <Section key={group.kind} number={index + 1} title={sheetTypeLabel[group.kind]}>
                <WordTable questions={group.questions} first={group.first} rowHeight="5.6mm" answers />
              </Section>
            ))}
          {page === 0 && sheet.back && (
            <>
              <h3 className="answer-heading">뒷면 정답</h3>
              <div className="answer-grid">
                {backAnswers(sheet.back, sheet.id).map(([title, first, answers], index) => (
                  <Section key={title} number={index + 1} title={title}>
                    <ol className="items">
                      {answers.map((answer, i) => <li key={i}><b>{first + i}.</b><div>{answer}</div></li>)}
                    </ol>
                  </Section>
                ))}
              </div>
            </>
          )}
        </Page>
      ))}
    </>
  );
}
