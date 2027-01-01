"use client";
import { useCallback, useEffect, useState } from "react";

/** 저장소에서 읽어 온다. 읽는 동안은 undefined. */
export function useLoaded<T>(load: () => Promise<T>, key = "") {
  const [value, setValue] = useState<T>();
  // load는 렌더링마다 새로 만들어지므로 key가 바뀔 때만 다시 읽는다.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reload = useCallback(async () => setValue(await load()), [key]);
  useEffect(() => void reload(), [reload]);
  return [value, reload, setValue] as const;
}

export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "알 수 없는 문제가 생겼어요.";

export const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("ko-KR", { month: "long", day: "numeric" });
