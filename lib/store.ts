import { z } from "zod";
import { bookSchema, sheetSchema, type Book, type Sheet } from "./types";

// 지금은 이 브라우저에만 저장한다. 수파베이스를 연결할 때 이 파일의 함수 안쪽만 바꾸면 되도록
// 화면에서는 저장소를 직접 쓰지 않고, 함수는 모두 Promise를 돌려준다.

const PASSCODE_KEY = "vocapa:passcode";
const BACKUP_KEY = "vocapa:last-backup";

function readAll<T extends { createdAt: string }>(kind: "book" | "sheet", schema: z.ZodType<T>): T[] {
  const items: T[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)!;
    if (!key.startsWith(`vocapa:${kind}:`)) continue;
    const item = read(key, schema);
    if (item) items.push(item);
  }
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function read<T>(key: string, schema: z.ZodType<T>): T | null {
  const text = localStorage.getItem(key);
  if (!text) return null;
  try {
    return schema.parse(JSON.parse(text));
  } catch (error) {
    console.error(`저장된 내용을 읽지 못함: ${key}`, error);
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    throw new Error("이 기기에 저장하지 못했어요. 저장 공간이 부족하거나 비공개 창일 수 있어요.");
  }
}

export const listBooks = async () => readAll<Book>("book", bookSchema);
export const getBook = async (id: string) => read<Book>(`vocapa:book:${id}`, bookSchema);
export const saveBook = async (book: Book) => write(`vocapa:book:${book.id}`, book);
export const deleteBook = async (id: string) => localStorage.removeItem(`vocapa:book:${id}`);

export const listSheets = async () => readAll<Sheet>("sheet", sheetSchema);
export const getSheet = async (id: string) => read<Sheet>(`vocapa:sheet:${id}`, sheetSchema);
export const saveSheet = async (sheet: Sheet) => write(`vocapa:sheet:${sheet.id}`, sheet);
export const deleteSheet = async (id: string) => localStorage.removeItem(`vocapa:sheet:${id}`);

export const getPasscode = () => localStorage.getItem(PASSCODE_KEY) ?? "";
export const setPasscode = (code: string) => localStorage.setItem(PASSCODE_KEY, code.trim());

const backupSchema = z.object({
  app: z.literal("vocapa"),
  version: z.literal(1),
  books: z.array(bookSchema),
  sheets: z.array(sheetSchema),
});

export async function exportBackup(): Promise<string> {
  const backup = { app: "vocapa", version: 1, books: await listBooks(), sheets: await listSheets() };
  return JSON.stringify(backup, null, 2);
}

export const lastBackup = () => localStorage.getItem(BACKUP_KEY);
export const markBackedUp = () => localStorage.setItem(BACKUP_KEY, new Date().toISOString());

/** 백업에 있는 항목을 더한다. 같은 항목은 백업 내용으로 바뀌고, 백업에 없는 항목은 그대로 둔다. */
export async function importBackup(text: string) {
  let parsed;
  try {
    parsed = backupSchema.parse(JSON.parse(text));
  } catch {
    throw new Error("이 서비스에서 만든 백업 파일이 아니에요.");
  }
  for (const book of parsed.books) await saveBook(book);
  for (const sheet of parsed.sheets) await saveSheet(sheet);
  return { books: parsed.books.length, sheets: parsed.sheets.length };
}
