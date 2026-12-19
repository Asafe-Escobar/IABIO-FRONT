"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2Icon, SparklesIcon, UserRoundPlusIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { api, unwrap } from "@/lib/api";
import type { Conversation } from "@/lib/api/types";
import { actionErrorMessage } from "@/features/inbox/errors";
import { inboxKeys } from "@/features/inbox/query-keys";

import { handoffKeys } from "./hooks";

const SKIPPED: Record<string, string> = {
  handoff: "A IA indica transferir este lead para um atendente.",
  skipped: "A IA não tem sugestão para a última mensagem.",
};

/**
 * Inbox right panel: "Transferir para atendente" (creates a manual handoff, the AI goes silent)
 * and "Sugestão da IA" (copilot: generates a reply without sending; the user can put it in the
 * composer).
 */
export function Copilot({
  conversation,
  waitingHuman,
  canAct,
  onUseSuggestion,
}: {
  conversation: Conversation;
  waitingHuman: boolean;
  canAct: boolean;
  onUseSuggestion: (text: string) => void;
}) {
  const queryClient = useQueryClient();
  const transfer = useMutation({
    mutationFn: () =>
      unwrap(api.POST("/v1/conversations/{id}/handoff", { params: { path: { id: conversation.id } }, body: {} })),
    onSuccess: () => {
      toast.success("Lead enviado para a fila de atendimento.");
      void queryClient.invalidateQueries({ queryKey: handoffKeys.all });
      void queryClient.invalidateQueries({ queryKey: inboxKeys.all });
    },
    onError: (error) => toast.error("Não foi possível transferir", { description: actionErrorMessage(error) }),
  });
  const suggestion = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/conversations/{id}/suggestion", { params: { path: { id: conversation.id } } })),
    onError: (error) => toast.error("Não foi possível gerar a sugestão", { description: actionErrorMessage(error) }),
  });

  if (conversation.status === "closed" || !canAct) return null;
  const result = suggestion.data;

  return (
    <div className="space-y-4">
      {conversation.status === "ai" && !waitingHuman ? (
        <Button variant="outline" className="w-full" disabled={transfer.isPending} onClick={() => transfer.mutate()}>
          {transfer.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : <UserRoundPlusIcon aria-hidden />}
          Transferir para atendente
        </Button>
      ) : null}

      {conversation.status === "human" ? (
        <section className="rounded-xl border p-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-ai">
              <SparklesIcon className="size-3.5" aria-hidden />
              Sugestão da IA
            </h3>
            <Button size="sm" variant="ghost" disabled={suggestion.isPending} onClick={() => suggestion.mutate()}>
              {suggestion.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
              {result ? "Gerar outra" : "Gerar"}
            </Button>
          </div>
          <div aria-live="polite">
            {result?.suggestion ? (
              <>
                <p className="mt-2 text-sm whitespace-pre-wrap">{result.suggestion}</p>
                <Button size="sm" className="mt-3" onClick={() => onUseSuggestion(result.suggestion!)}>
                  Usar resposta
                </Button>
              </>
            ) : result ? (
              <p className="mt-2 text-sm text-muted-foreground">{SKIPPED[result.status] ?? SKIPPED.skipped}</p>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">A IA sugere uma resposta; nada é enviado sem você.</p>
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}
