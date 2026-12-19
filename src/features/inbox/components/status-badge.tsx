import { cn } from "@/lib/utils";

import type { ConversationStatus } from "../types";

type Tone = ConversationStatus | "waiting";

const STYLES: Record<Tone, { label: string; className: string }> = {
  ai: { label: "IA atendendo", className: "bg-ai-soft text-ai" },
  waiting: { label: "Aguardando humano", className: "bg-warning-soft text-warning" },
  human: { label: "Com atendente", className: "bg-success-soft text-success" },
  closed: { label: "Encerrada", className: "bg-muted text-muted-foreground" },
};

/** Conversation state pill (docs/design). A pending handoff shows as "Aguardando humano". */
export function StatusBadge({
  status,
  waitingHuman = false,
  dot = false,
  className,
}: {
  status: ConversationStatus;
  waitingHuman?: boolean;
  dot?: boolean;
  className?: string;
}) {
  const tone: Tone = waitingHuman && status !== "closed" ? "waiting" : status;
  const { label, className: toneClass } = STYLES[tone];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs font-medium", toneClass, className)}>
      {dot ? <span className="size-1.5 rounded-full bg-current" aria-hidden /> : null}
      {label}
    </span>
  );
}
