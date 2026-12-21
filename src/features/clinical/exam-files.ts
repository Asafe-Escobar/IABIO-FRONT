"use client";

import { env } from "@/lib/env";
import { getSessionSnapshot } from "@/lib/auth/session-store";
import { getMockReady } from "@/mocks/ready";

export const EXAM_FILE_ACCEPT = "application/pdf,image/png,image/jpeg,image/webp";
const ALLOWED_MIME_TYPES = EXAM_FILE_ACCEPT.split(",");
export const EXAM_FILE_MAX_BYTES = 10 * 1024 * 1024;

/** Client-side pre-check mirroring the API rules (PDF, JPG, PNG or WEBP, up to 10 MB). */
export function validateExamFile(file: File): void {
  if (!ALLOWED_MIME_TYPES.includes(file.type.toLowerCase())) throw new Error("Formato não suportado: envie PDF, JPG, PNG ou WEBP");
  if (file.size === 0) throw new Error("Arquivo vazio");
  if (file.size > EXAM_FILE_MAX_BYTES) throw new Error("Arquivo maior que 10 MB");
}

async function errorMessage(res: Response, fallback: string): Promise<string> {
  const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
  return body?.error?.message ?? fallback;
}

/** Uploads a document/photo (PDF, JPG, PNG, WEBP, up to 10 MB) to an exam of the clinical or patient portal. */
export async function uploadExamAttachment(kind: "clinical" | "patient", examId: string, file: File): Promise<void> {
  validateExamFile(file);
  const token = getSessionSnapshot()?.token;
  const base = kind === "clinical" ? "/v1/clinical/exams" : "/v1/patient/exams";
  if (env.apiMocking) await getMockReady();
  // Build the multipart body bytes directly: works in browsers and avoids jsdom Blob/FormData limits.
  const boundary = `----iabio-exam-${crypto.randomUUID()}`;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const encoder = new TextEncoder();
  const filename = file.name.replace(/["\r\n\\]/g, "_");
  const head = encoder.encode(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${file.type.toLowerCase()}\r\n\r\n`,
  );
  const tail = encoder.encode(`\r\n--${boundary}--\r\n`);
  const body = new Uint8Array(head.length + bytes.length + tail.length);
  body.set(head, 0);
  body.set(bytes, head.length);
  body.set(tail, head.length + bytes.length);
  let res: Response;
  try {
    res = await fetch(`${env.apiUrl}${base}/${encodeURIComponent(examId)}/attachments`, {
      method: "POST",
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        "content-type": `multipart/form-data; boundary=${boundary}`,
      },
      body,
    });
  } catch {
    throw new Error("Não foi possível conectar à API. Verifique sua conexão e tente de novo.");
  }
  if (!res.ok) throw new Error(await errorMessage(res, "Não foi possível anexar o arquivo"));
}

/** Opens a private attachment in a new tab (authenticated fetch -> blob URL). */
export async function openExamAttachment(kind: "clinical" | "patient", attachmentId: string): Promise<void> {
  const token = getSessionSnapshot()?.token;
  const base = kind === "clinical" ? "/v1/clinical/exam-attachments" : "/v1/patient/exam-attachments";
  if (env.apiMocking) await getMockReady();
  let res: Response;
  try {
    res = await fetch(`${env.apiUrl}${base}/${encodeURIComponent(attachmentId)}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  } catch {
    throw new Error("Não foi possível conectar à API. Verifique sua conexão e tente de novo.");
  }
  if (!res.ok) throw new Error(await errorMessage(res, "Não foi possível abrir o anexo"));
  const url = URL.createObjectURL(await res.blob());
  window.open(url, "_blank", "noopener");
  // The new tab needs the blob URL alive while it loads; release it afterwards.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
