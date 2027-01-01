"use client";
import Link from "next/link";
import type { AiStatus } from "@/lib/api";
import { getPasscode } from "@/lib/store";

export function AiNotice({ status }: { status: AiStatus }) {
  if (!status.ready || !status.needsPasscode || getPasscode()) return null;
  return <p className="notice"><Link href="/settings">설정</Link>에서 이용 코드를 입력해 주세요.</p>;
}
