"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { PageGuard } from "@/components/layout/page-guard";
import { PageHeader } from "@/components/layout/page-header";
import { ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, describeApiError, unwrap } from "@/lib/api";
import { actionErrorMessage } from "@/features/inbox/errors";
import { cn } from "@/lib/utils";

const KEY = ["ai-chat"] as const;
const SUGGESTIONS = ["Quantos profissionais ativos temos?", "Resumo das consultas e alertas clínicos", "Como está o funil e o financeiro?"];

export function AiChatPage() {
  const qc = useQueryClient();
  const history = useQuery({ queryKey: [...KEY, "history"], queryFn: ({ signal }) => unwrap(api.GET("/v1/ai/chat/history", { signal })) });
  const [message, setMessage] = useState("");
  const [followUps, setFollowUps] = useState<string[]>([]);
  const [sources, setSources] = useState<string[]>([]);
  const ask = useMutation({
    mutationFn: (text: string) => unwrap(api.POST("/v1/ai/chat", { body: { message: text } })),
    onSuccess: (r) => {
      setMessage("");
      setFollowUps(r.followUps);
      setSources(r.sources);
      void qc.invalidateQueries({ queryKey: KEY });
    },
    onError: (e) => toast.error("Não foi possível perguntar à IA", { description: actionErrorMessage(e) }),
  });

  const send = (text: string) => {
    const t = text.trim();
    if (t) ask.mutate(t);
  };

  return (
    <PageGuard>
      <div className="space-y-6">
        <PageHeader
          title="Assistente IA da clínica"
          description="Converse com os dados reais da instituição: equipe, pacientes, consultas, funil, financeiro e atividade clínica. A IA responde somente com base no banco de dados."
        />

        <section aria-label="Conversa com a IA" className="rounded-2xl border bg-card p-5">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {SUGGESTIONS.map((s) => (
              <Button key={s} size="sm" variant="outline" onClick={() => setMessage(s)} disabled={ask.isPending}>
                {s}
              </Button>
            ))}
          </div>

          {history.isPending ? (
            <LoadingState rows={3} />
          ) : history.isError ? (
            <ErrorState description={describeApiError(history.error)} onRetry={() => void history.refetch()} />
          ) : (
            <ul className="space-y-3">
              {history.data.items.length === 0 ? (
                <li className="text-sm text-muted-foreground">Faça a primeira pergunta sobre a clínica (ex.: “Quantos profissionais ativos temos?”).</li>
              ) : null}
              {history.data.items.map((m) => (
                <li key={m.id} className={cn("max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-line", m.role === "user" ? "ml-auto bg-primary text-primary-foreground" : "bg-muted")}>
                  {m.content}
                </li>
              ))}
              {ask.isPending ? <li className="max-w-[90%] rounded-2xl bg-muted px-3.5 py-2.5 text-sm text-muted-foreground">Consultando os dados da clínica…</li> : null}
            </ul>
          )}

          <form
            className="mt-4 flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              send(message);
            }}
          >
            <div className="min-w-64 flex-1">
              <label htmlFor="ai-chat-input" className="sr-only">
                Pergunta para a IA
              </label>
              <Input id="ai-chat-input" aria-label="Pergunta para a IA" placeholder="Pergunte sobre os dados da clínica…" value={message} onChange={(e) => setMessage(e.target.value)} />
            </div>
            <Button type="submit" disabled={ask.isPending || !message.trim()}>Perguntar</Button>
          </form>

          {followUps.length ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">Perguntas sugeridas:</span>
              {followUps.map((f) => (
                <Button key={f} size="sm" variant="ghost" onClick={() => setMessage(f)}>
                  {f}
                </Button>
              ))}
            </div>
          ) : null}
          {sources.length ? <p className="mt-2 text-xs text-muted-foreground">Fontes usadas no resumo: {sources.join(", ")}</p> : null}
        </section>
      </div>
    </PageGuard>
  );
}
