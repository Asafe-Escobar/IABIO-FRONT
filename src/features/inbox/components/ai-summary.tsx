"use client";

import { ChevronDownIcon, SparklesIcon } from "lucide-react";
import { useId, useState } from "react";

import type { Conversation } from "@/lib/api/types";
import { cn } from "@/lib/utils";

/** AI summary pinned at the top of the thread (collapsible to save space on small screens). */
export function AiSummary({ conversation }: { conversation: Conversation }) {
  const [open, setOpen] = useState(true);
  const contentId = useId();

  return (
    <section aria-label="Resumo da IA" className="border-b bg-sky-50/70 px-3 py-2 sm:px-4 dark:bg-sky-950/40">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={contentId}
        className="flex w-full items-center gap-2 rounded-sm text-left text-xs font-semibold text-sky-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-sky-100"
      >
        <SparklesIcon className="size-3.5" aria-hidden />
        Resumo da IA
        {conversation.aiTurnCount > 0 ? (
          <span className="font-normal text-sky-800/80 dark:text-sky-200/80">
            · {conversation.aiTurnCount} {conversation.aiTurnCount === 1 ? "turno" : "turnos"}
          </span>
        ) : null}
        <ChevronDownIcon className={cn("ml-auto size-4 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      <div id={contentId} hidden={!open} className="pt-1.5">
        {conversation.summary ? (
          <p className="max-h-32 overflow-y-auto whitespace-pre-wrap text-sm text-sky-950 dark:text-sky-50">
            {conversation.summary}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">A IA ainda não gerou um resumo desta conversa.</p>
        )}
      </div>
    </section>
  );
}
