"use client";
import Link from "next/link";
import type { AiStatus } from "@/lib/api";
import { getPasscode } from "@/lib/store";

/** AI 기능을 지금 쓸 수 없는 이유. 쓸 수 있으면 아무것도 보이지 않는다. */
export function AiNotice({ status, feature }: { status: AiStatus; feature: string }) {
  if (status.missing === "key") {
    return <p className="notice">{feature}에는 Claude API 키가 필요해요. 키를 연결하기 전에는 이 기능만 쓸 수 없어요.</p>;
  }
  if (status.missing === "passcode") {
    return <p className="notice">{feature}을 쓰려면 서버에 이용 코드(APP_PASSCODE)를 먼저 정해야 해요.</p>;
  }
  if (status.needsPasscode && !getPasscode()) {
    return <p className="notice">{feature}을 쓰려면 <Link href="/settings">설정</Link>에서 이용 코드를 입력해 주세요.</p>;
  }
  return null;
}
