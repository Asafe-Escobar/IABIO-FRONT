import type { Message } from "@/lib/api/types";

import type { ConversationFilter, ConversationStatus } from "./types";

export const STATUS_LABELS: Record<ConversationStatus, string> = {
  ai: "IA",
  human: "Atendente",
  closed: "Encerrada",
};

export const FILTER_LABELS: Record<ConversationFilter, string> = {
  all: "Todas",
  ai: "IA atendendo",
  waiting: "Aguardando humano",
  mine: "Comigo",
};

export const DELIVERY_LABELS: Record<Message["deliveryStatus"], string> = {
  received: "Recebida",
  queued: "Na fila de envio",
  sent: "Enviada",
  delivered: "Entregue",
  read: "Lida",
  failed: "Falhou",
  blocked: "Bloqueada pelas regras de envio",
};

const TYPE_PREVIEW: Record<Message["type"], string> = {
  text: "Mensagem",
  audio: "Áudio",
  image: "Imagem",
  document: "Documento",
  location: "Localização",
  other: "Mensagem",
};

export function messagePreview(message: Pick<Message, "type" | "text" | "transcription" | "author">): string {
  const body = message.text?.trim() || message.transcription?.trim() || TYPE_PREVIEW[message.type];
  const prefix = message.author === "ai" ? "IA: " : message.author === "human" ? "Equipe: " : "";
  return prefix + body;
}

/** Gateway/Meta failure codes (Message.failureReason) the attendant can act on. */
const FAILURE_REASONS: Record<string, string> = {
  meta_130497: "A conta do WhatsApp não pode enviar mensagens para este país.",
  meta_131026: "O número não recebe mensagens (sem WhatsApp ou app desatualizado).",
  meta_131047: "Mais de 24 h sem resposta do lead: só modelo aprovado pode ser enviado.",
  meta_131049: "O WhatsApp limitou mensagens para este lead. Tente mais tarde.",
  meta_131056: "Muitas mensagens seguidas para este lead. Aguarde um pouco.",
  meta_368: "O número está temporariamente bloqueado pelo WhatsApp.",
  opted_out: "O lead pediu para não receber mensagens.",
};

/** Readable reason, keeping the raw code so support can look it up. */
export function failureReasonLabel(reason: string): string {
  const known = FAILURE_REASONS[reason];
  return known ? `${known} (${reason})` : `Motivo: ${reason}`;
}
