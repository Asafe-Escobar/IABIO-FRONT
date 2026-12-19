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
