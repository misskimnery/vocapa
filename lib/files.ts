import Papa from "papaparse";
import type { Word } from "./types";
import { wordsFromRows, wordsFromText } from "./words";

/** 한국어 엑셀이 저장한 CSV는 UTF-8이 아닌 경우가 많다. */
export function decodeText(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("euc-kr").decode(bytes);
  }
}

export function wordsFromCsv(text: string): Word[] {
  return wordsFromRows(Papa.parse<string[]>(text, { skipEmptyLines: "greedy" }).data);
}

export async function wordsFromSpreadsheet(file: File): Promise<Word[]> {
  if (/\.xls$/i.test(file.name)) {
    throw new Error("옛 엑셀 형식(.xls)이에요. 엑셀에서 .xlsx로 저장해 다시 올려 주세요.");
  }
  if (/\.xlsx$/i.test(file.name)) {
    const { default: readExcelFile } = await import("read-excel-file/browser");
    const sheets = await readExcelFile(file).catch(() => {
      throw new Error("엑셀 파일을 열지 못했어요. 암호가 걸려 있지 않은지 확인해 주세요.");
    });
    return sheets.flatMap((sheet) => wordsFromRows(sheet.data as unknown[][]));
  }
  const text = decodeText(await file.arrayBuffer());
  return /\.txt$/i.test(file.name) ? wordsFromText(text) : wordsFromCsv(text);
}

export const isSpreadsheet = (file: File) => /\.(xlsx|xls|csv|tsv|txt)$/i.test(file.name);
