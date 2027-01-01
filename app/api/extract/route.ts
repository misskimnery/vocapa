import { errorResponse, extractWords, imageTypes, rejectRequest } from "@/lib/ai";
import { MAX_UPLOAD_BYTES } from "@/lib/limits";

export const maxDuration = 300;

export async function POST(request: Request) {
  const rejected = rejectRequest(request);
  if (rejected) return rejected;
  const file = (await request.formData().catch(() => null))?.get("file");
  if (!(file instanceof File) || ![...imageTypes, "application/pdf"].includes(file.type)) {
    return Response.json({ error: "사진이나 PDF 파일만 읽을 수 있어요." }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return Response.json({ error: "파일이 너무 커요." }, { status: 413 });
  }
  try {
    return Response.json({ words: await extractWords(file, request.signal) });
  } catch (error) {
    return errorResponse(error);
  }
}
