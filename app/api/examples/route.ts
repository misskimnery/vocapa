import { errorResponse, exampleRequestSchema, rejectRequest, writeExamples } from "@/lib/ai";

export const maxDuration = 300;

export async function POST(request: Request) {
  const rejected = rejectRequest(request);
  if (rejected) return rejected;
  const body = exampleRequestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "요청 형식이 잘못됐어요." }, { status: 400 });
  try {
    return Response.json({ examples: await writeExamples(body.data, request.signal) });
  } catch (error) {
    return errorResponse(error);
  }
}
