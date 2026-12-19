import {
  AlertCircleIcon,
  CheckCheckIcon,
  CheckIcon,
  Clock3Icon,
  FileTextIcon,
  MapPinIcon,
  type LucideIcon,
} from "lucide-react";

import type { Message } from "@/lib/api/types";
import { cn } from "@/lib/utils";

import { formatFullDateTime, formatMessageTime } from "../format";
import { DELIVERY_LABELS, failureReasonLabel } from "../labels";

const DELIVERY_ICONS: Partial<Record<Message["deliveryStatus"], LucideIcon>> = {
  queued: Clock3Icon,
  sent: CheckIcon,
  delivered: CheckCheckIcon,
  read: CheckCheckIcon,
  failed: AlertCircleIcon,
  blocked: AlertCircleIcon,
};

function authorLabel(message: Message, currentUserId: string): string | null {
  if (message.author === "ai") return "IA";
  if (message.author === "human") return message.authorUserId === currentUserId ? "Você" : "Atendente";
  return null;
}

function MessageBody({ message }: { message: Message }) {
  const text = message.text?.trim();
  switch (message.type) {
    case "audio":
      return (
        <div className="space-y-1.5">
          {message.mediaUrl ? (
            <audio controls preload="none" src={message.mediaUrl} className="h-9 max-w-full">
              <a href={message.mediaUrl}>Baixar áudio</a>
            </audio>
          ) : (
            <p className="italic text-muted-foreground">Áudio</p>
          )}
          {message.transcription ? (
            <p className="text-sm">
              <span className="font-medium">Transcrição: </span>
              {message.transcription}
            </p>
          ) : null}
        </div>
      );
    case "image":
      return (
        <div className="space-y-1.5">
          {message.mediaUrl ? (
            <a href={message.mediaUrl} target="_blank" rel="noopener noreferrer" className="block">
              {/* Media comes from the WhatsApp gateway's storage (any host): next/image needs fixed hosts. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={message.mediaUrl}
                alt={text ? `Imagem: ${text}` : "Imagem enviada na conversa"}
                className="max-h-64 rounded-md object-cover"
                loading="lazy"
              />
            </a>
          ) : (
            <p className="italic text-muted-foreground">Imagem</p>
          )}
          {text ? <p className="whitespace-pre-wrap break-words">{text}</p> : null}
        </div>
      );
    case "document":
      return (
        <div className="space-y-1.5">
          {message.mediaUrl ? (
            <a
              href={message.mediaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 underline underline-offset-2"
            >
              <FileTextIcon className="size-4" aria-hidden />
              Abrir documento
            </a>
          ) : (
            <p className="italic text-muted-foreground">Documento</p>
          )}
          {text ? <p className="whitespace-pre-wrap break-words">{text}</p> : null}
        </div>
      );
    case "location":
      return (
        <p className="inline-flex items-center gap-2">
          <MapPinIcon className="size-4" aria-hidden />
          {text || "Localização compartilhada"}
        </p>
      );
    case "other":
      return <p className="italic text-muted-foreground">{text || "Tipo de mensagem não suportado no painel"}</p>;
    default:
      return <p className="whitespace-pre-wrap break-words">{text}</p>;
  }
}

export function MessageBubble({ message, currentUserId }: { message: Message; currentUserId: string }) {
  const outbound = message.direction === "outbound";
  const label = authorLabel(message, currentUserId);
  const DeliveryIcon = outbound ? DELIVERY_ICONS[message.deliveryStatus] : undefined;
  const problem = message.deliveryStatus === "failed" || message.deliveryStatus === "blocked";

  return (
    <div className={cn("flex", outbound ? "justify-end" : "justify-start")}>
      <article
        aria-label={`${label ?? "Lead"}, ${formatFullDateTime(message.createdAt)}`}
        className={cn(
          "max-w-[85%] rounded-[14px] px-3.5 py-2.5 text-sm sm:max-w-[70%]",
          message.author === "lead" && "rounded-tl-[4px] border bg-card",
          message.author === "ai" && "rounded-tr-[4px] bg-ai-soft",
          message.author === "human" && "rounded-tr-[4px] bg-accent",
          problem && "border border-destructive/50",
        )}
      >
        <MessageBody message={message} />
        <p
          className={cn(
            "mt-1 flex items-center gap-1 text-[11px]",
            message.author === "ai" ? "text-ai" : message.author === "human" ? "text-accent-foreground" : "text-muted-foreground",
          )}
        >
          <time dateTime={message.createdAt} title={formatFullDateTime(message.createdAt)}>
            {label ? `${label} · ` : ""}
            {formatMessageTime(message.createdAt)}
          </time>
          {DeliveryIcon ? (
            <span
              title={DELIVERY_LABELS[message.deliveryStatus]}
              className={cn(
                "inline-flex",
                message.deliveryStatus === "read" && "text-sky-600 dark:text-sky-400",
                problem && "text-destructive",
              )}
            >
              <DeliveryIcon className="size-3.5" aria-hidden />
              <span className="sr-only">{DELIVERY_LABELS[message.deliveryStatus]}</span>
            </span>
          ) : null}
        </p>
        {problem ? (
          <p className="mt-1 text-xs font-medium text-destructive">
            {DELIVERY_LABELS[message.deliveryStatus]}
            {message.failureReason ? ` · ${failureReasonLabel(message.failureReason)}` : null}
          </p>
        ) : null}
      </article>
    </div>
  );
}
