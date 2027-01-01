"use client";
import Link from "next/link";
import { shortDate, useLoaded } from "@/components/useLoaded";
import { deleteBook, deleteSheet, listBooks, listSheets } from "@/lib/store";
import { sheetTypeLabel } from "@/lib/types";

export default function Home() {
  const [books, reloadBooks] = useLoaded(listBooks);
  const [sheets, reloadSheets] = useLoaded(listSheets);
  if (!books || !sheets) return null;

  return (
    <>
      <div className="title-row">
        <h1>단어장</h1>
        <Link className="button primary" href="/books/new">단어장 등록</Link>
      </div>
      {books.length === 0 && (
        <p className="empty">아직 단어장이 없어요. 사진이나 파일을 올리면 단어 목록이 만들어져요.</p>
      )}
      <ul className="list">
        {books.map((book) => (
          <li key={book.id}>
            <Link href={`/books/${book.id}`} className="list-main">
              <strong>{book.title}</strong>
              <span>{book.words.length}단어 · {shortDate(book.createdAt)}</span>
            </Link>
            {book.confirmed ? (
              <Link className="button" href={`/books/${book.id}/sheets/new`}>시험지 만들기</Link>
            ) : (
              <Link className="button warn" href={`/books/${book.id}`}>확인하기</Link>
            )}
            <button
              className="text"
              aria-label={`${book.title} 삭제`}
              onClick={async () => {
                if (!confirm(`‘${book.title}’ 단어장을 삭제할까요? 되돌릴 수 없어요. 이미 만든 시험지는 남아요.`)) return;
                await deleteBook(book.id);
                await reloadBooks();
              }}
            >
              삭제
            </button>
          </li>
        ))}
      </ul>

      <h2>만든 시험지</h2>
      {sheets.length === 0 && <p className="empty">만든 시험지는 여기에 남아서 언제든 다시 인쇄할 수 있어요.</p>}
      <ul className="list">
        {sheets.map((sheet) => (
          <li key={sheet.id}>
            <Link href={`/sheets?ids=${sheet.id}`} className="list-main">
              <strong>{sheet.title}</strong>
              <span>{sheetTypeLabel[sheet.type]} · {sheet.questions.length}문항{sheet.back && " + 응용문제"} · {shortDate(sheet.createdAt)}</span>
            </Link>
            <Link className="button" href={`/sheets?ids=${sheet.id}`}>인쇄</Link>
            <button
              className="text"
              aria-label={`${sheet.title} ${sheetTypeLabel[sheet.type]} 시험지 삭제`}
              onClick={async () => {
                if (!confirm(`‘${sheet.title}’ 시험지를 삭제할까요? 되돌릴 수 없어요.`)) return;
                await deleteSheet(sheet.id);
                await reloadSheets();
              }}
            >
              삭제
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
