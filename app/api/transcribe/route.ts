import { NextResponse } from "next/server";
import OpenAI from "openai";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json(
      { error: "OPENAI_API_KEY is not configured on the server." },
      { status: 500 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Invalid FormData." },
      { status: 400 }
    );
  }

  const audio = formData.get("audio");
  // FormData.get returns FormDataEntryValue (string | File). In Node 20+ runtime
  // both Blob and File are globals; we duck-type via .arrayBuffer to be safe
  // across TS lib variations.
  if (
    !audio ||
    typeof audio === "string" ||
    typeof (audio as Blob).arrayBuffer !== "function"
  ) {
    return NextResponse.json(
      { error: "Missing audio file in the 'audio' field." },
      { status: 400 }
    );
  }

  const blob = audio as Blob;
  const FileCtor = (globalThis as unknown as { File: typeof File }).File;
  const file =
    blob instanceof FileCtor
      ? (blob as File)
      : new FileCtor([blob], "audio.webm", { type: blob.type || "audio/webm" });

  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  try {
    const response = await client.audio.transcriptions.create({
      file,
      model: "whisper-1",
      language: "en",
      response_format: "json",
    });
    return NextResponse.json({ transcript: response.text ?? "" });
  } catch (e: unknown) {
    const err = e as { status?: number; message?: string };
    const status = err?.status ?? 500;
    let message = "Error transcribing the audio.";
    if (status === 401) message = "Invalid OpenAI API key.";
    else if (status === 429)
      message = "Usage limit reached. Please try again in a moment.";
    else if (err?.message) message = err.message;
    return NextResponse.json({ error: message }, { status });
  }
}
