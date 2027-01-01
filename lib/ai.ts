import "server-only";
import { timingSafeEqual, createHash } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { MIN_BACK_WORDS } from "./limits";
import { backPrompt, extractPrompt, extractSchema } from "./prompts";
import { backSchema, levels } from "./types";

const MODEL = "claude-opus-5-6";

export class AiError extends Error {}

const configuredPasscode = () => process.env.APP_PASSCODE?.trim() ?? "";

/** 인터넷에 올렸는데 이용 코드를 정하지 않았다면 AI 기능을 막는다. 남이 요금을 쓰지 못하게 하기 위해서다. */
export function aiStatus() {
  const missing: "key" | "passcode" | null = !process.env.ANTHROPIC_API_KEY
    ? "key"
    : process.env.NODE_ENV === "production" && !configuredPasscode()
      ? "passcode"
      : null;
  return { ready: missing === null, missing, needsPasscode: configuredPasscode() !== "" };
}

const digest = (text: string) => createHash("sha256").update(text).digest();

/** 요청을 받아도 되면 null, 아니면 돌려줄 오류 응답 */
export function rejectRequest(request: Request): Response | null {
  const status = aiStatus();
  if (!status.ready) {
    return Response.json({ error: "AI 기능이 아직 설정되지 않았어요." }, { status: 503 });
  }
  if (status.needsPasscode) {
    let given = "";
    try {
      given = decodeURIComponent(request.headers.get("x-passcode") ?? "");
    } catch {
      // 잘못된 인코딩은 틀린 코드로 본다.
    }
    if (!timingSafeEqual(digest(given), digest(configuredPasscode()))) {
      return Response.json({ error: "이용 코드가 맞지 않아요. 설정에서 확인해 주세요." }, { status: 401 });
    }
  }
  return null;
}

export function errorResponse(error: unknown): Response {
  if (error instanceof AiError) return Response.json({ error: error.message }, { status: 502 });
  console.error(error);
  let message = "AI 요청에 실패했어요. 잠시 뒤 다시 시도해 주세요.";
  if (error instanceof Anthropic.AuthenticationError) message = "Claude API 키가 올바르지 않아요.";
  else if (error instanceof Anthropic.RateLimitError) message = "요청이 몰렸어요. 1분 뒤 다시 시도해 주세요.";
  else if (error instanceof Anthropic.BadRequestError) {
    message = "AI가 요청을 처리하지 못했어요. 파일이 손상되지 않았는지, API 잔액이 남았는지 확인해 주세요.";
  }
  return Response.json({ error: message }, { status: 502 });
}

async function ask<Schema extends z.ZodType>(
  schema: Schema,
  system: string,
  content: Anthropic.Beta.BetaContentBlockParam[],
  signal: AbortSignal,
  effort: "low" | "medium" = "low",
): Promise<z.infer<Schema>> {
  const stream = new Anthropic().beta.messages.stream(
    {
      model: MODEL,
      max_tokens: 32000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system,
      messages: [{ role: "user", content }],
      output_config: { effort, format: betaZodOutputFormat(schema) },
    },
    { signal },
  );
  const message = await stream.finalMessage();
  if (message.stop_reason === "max_tokens") {
    throw new AiError("한 번에 읽기에는 단어가 너무 많아요. 나누어 올려 주세요.");
  }
  if (message.stop_reason !== "end_turn" || !message.parsed_output) {
    throw new AiError("AI가 결과를 만들지 못했어요. 다시 시도해 주세요.");
  }
  return message.parsed_output as z.infer<Schema>;
}

export const imageTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
type ImageType = (typeof imageTypes)[number];

export async function extractWords(file: File, signal: AbortSignal) {
  const data = Buffer.from(await file.arrayBuffer()).toString("base64");
  const source: Anthropic.Beta.BetaContentBlockParam =
    file.type === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data } }
      : { type: "image", source: { type: "base64", media_type: file.type as ImageType, data } };
  const result = await ask(
    extractSchema,
    extractPrompt,
    [source, { type: "text", text: "Transcribe the vocabulary list." }],
    signal,
  );
  return result.words;
}

export const backRequestSchema = z.object({
  level: z.enum(levels),
  words: z
    .array(z.object({ term: z.string().min(1).max(100), meaning: z.string().max(500), pos: z.string().max(50) }))
    .min(MIN_BACK_WORDS)
    .max(200),
});

export async function writeBack({ level, words }: z.infer<typeof backRequestSchema>, signal: AbortSignal) {
  return ask(
    backSchema,
    backPrompt(level),
    [{ type: "text", text: JSON.stringify(words) }],
    signal,
    "medium",
  );
}
