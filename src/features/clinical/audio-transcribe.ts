"use client";

import { reportUnauthorized } from "@/lib/api";
import { env } from "@/lib/env";
import { getSessionSnapshot } from "@/lib/auth/session-store";
import { getMockReady } from "@/mocks/ready";

export const AUDIO_ACCEPT = "audio/webm,audio/ogg,audio/mpeg,audio/mp3,audio/mp4,audio/m4a,audio/x-m4a,audio/wav,audio/x-wav,audio/wave,audio/*";
export const AUDIO_MAX_BYTES = 25 * 1024 * 1024;
const ALLOWED_AUDIO_MIME_TYPES = [
  "audio/webm",
  "audio/ogg",
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "video/webm",
  "video/ogg",
];

function normalizedMime(file: File): string {
  return (file.type || "").toLowerCase().split(";")[0]?.trim() ?? "";
}

/** Client-side pre-check mirroring the API audio rules (WEBM, OGG, MP3, M4A or WAV, up to 25 MB). */
export function validateAudioFile(file: File): void {
  if (!ALLOWED_AUDIO_MIME_TYPES.includes(normalizedMime(file))) {
    throw new Error("Formato de áudio não suportado: envie WEBM, OGG, MP3, M4A ou WAV");
  }
  if (file.size === 0) throw new Error("Arquivo de áudio vazio");
  if (file.size > AUDIO_MAX_BYTES) throw new Error("Áudio maior que 25 MB");
}

/** Sends a dictation audio (multipart field `file`) to the transcribe endpoint; returns only the text. */
export async function transcribeAudioFile(patientContactId: string, file: File): Promise<string> {
  validateAudioFile(file);
  const token = getSessionSnapshot()?.token;
  const authorization = token ? `Bearer ${token}` : null;
  if (env.apiMocking) await getMockReady();

  // Build multipart bytes directly: works in browsers and avoids jsdom Blob/FormData limits.
  const boundary = `----iabio-audio-${crypto.randomUUID()}`;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const encoder = new TextEncoder();
  const filename = file.name.replace(/["\r\n\\]/g, "_");
  const head = encoder.encode(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${normalizedMime(file) || "application/octet-stream"}\r\n\r\n`,
  );
  const tail = encoder.encode(`\r\n--${boundary}--\r\n`);
  const body = new Uint8Array(head.length + bytes.length + tail.length);
  body.set(head, 0);
  body.set(bytes, head.length);
  body.set(tail, head.length + bytes.length);

  let res: Response;
  try {
    res = await fetch(`${env.apiUrl}/v1/clinical/patients/${encodeURIComponent(patientContactId)}/transcribe`, {
      method: "POST",
      headers: {
        ...(authorization ? { authorization } : {}),
        "content-type": `multipart/form-data; boundary=${boundary}`,
      },
      body,
    });
  } catch {
    throw new Error("Não foi possível conectar à API. Verifique sua conexão e tente de novo.");
  }
  if (res.status === 401) {
    // Same session-expiry behavior as the typed API client middleware.
    reportUnauthorized(authorization);
  }
  if (!res.ok) {
    const errorBody = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new Error(errorBody?.error?.message ?? "Não foi possível transcrever o áudio agora.");
  }
  const data = (await res.json().catch(() => null)) as { text?: unknown } | null;
  return typeof data?.text === "string" ? data.text.trim() : "";
}
