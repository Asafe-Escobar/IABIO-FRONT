"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { PageGuard } from "@/components/layout/page-guard";
import { PageHeader } from "@/components/layout/page-header";
import { ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, describeApiError, unwrap } from "@/lib/api";
import { actionErrorMessage } from "@/features/inbox/errors";
import { formatListTime } from "@/features/inbox/format";
import { cn } from "@/lib/utils";

const KEY = ["team-chat"] as const;
const card = "rounded-2xl border bg-card p-5";

export function TeamChatPage() {
  const qc = useQueryClient();
  const threads = useQuery({
    queryKey: [...KEY, "threads"],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/team-chat/threads", { signal })),
    refetchInterval: 15_000,
  });
  const [chosen, setChosen] = useState<string | null>(null);
  const current = chosen ?? threads.data?.items[0]?.patientContactId ?? null;
  const currentThread = threads.data?.items.find((t) => t.patientContactId === current);
  const messages = useQuery({
    queryKey: [...KEY, "messages", current],
    enabled: current !== null,
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/team-chat/threads/{patientContactId}/messages", { params: { path: { patientContactId: current! } }, signal })),
    refetchInterval: 15_000,
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: KEY });

  const [reply, setReply] = useState("");
  const send = useMutation({
    mutationFn: () =>
      unwrap(api.POST("/v1/clinical/team-chat/threads/{patientContactId}/messages", { params: { path: { patientContactId: current! } }, body: { body: reply } })),
    onSuccess: () => {
      setReply("");
      refresh();
      toast.success("Resposta enviada ao paciente.");
    },
    onError: (e) => toast.error("Não foi possível responder", { description: actionErrorMessage(e) }),
  });
  const suggest = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/clinical/team-chat/threads/{patientContactId}/ai-suggest", { params: { path: { patientContactId: current! } } })),
    onError: (e) => toast.error("Não foi possível gerar a sugestão", { description: actionErrorMessage(e) }),
  });

  return (
    <PageGuard>
      <div className="space-y-6">
        <PageHeader
          title="Mensagens dos pacientes"
          description="Chat entre o paciente (portal) e a equipe da clínica. Sinais clínicos são encaminhados ao time clínico e pedidos administrativos à recepção; a IA ajuda a redigir a resposta."
        />
        {threads.isPending ? (
          <LoadingState rows={5} />
        ) : threads.isError ? (
          <ErrorState description={describeApiError(threads.error)} onRetry={() => void threads.refetch()} />
        ) : threads.data.items.length === 0 ? (
          <p className="rounded-2xl border bg-card p-5 text-sm text-muted-foreground">Nenhuma conversa de paciente ainda. As mensagens enviadas pelo portal aparecem aqui.</p>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
            <aside aria-label="Conversas" className="space-y-1">
              {threads.data.items.map((t) => (
                <button
                  key={t.patientContactId}
                  type="button"
                  aria-pressed={current === t.patientContactId}
                  onClick={() => {
                    setChosen(t.patientContactId);
                    suggest.reset();
                  }}
                  className={cn("w-full rounded-xl border px-3 py-2.5 text-left text-sm transition-colors", current === t.patientContactId ? "border-primary bg-sidebar-accent text-sidebar-accent-foreground" : "bg-card hover:bg-muted")}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-medium">{t.patientName ?? "Paciente"}</span>
                    {t.clinicalCount > 0 ? <span className="rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[11px] text-amber-800">clínico</span> : null}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">{t.lastBody}</span>
                </button>
              ))}
            </aside>

            {current ? (
              <section aria-label="Conversa" className={card}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-heading text-lg font-semibold">{currentThread?.patientName ?? "Paciente"}</h2>
                  {currentThread?.lastRoutedTo ? (
                    <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                      Última mensagem: {currentThread.lastRoutedTo === "clinical" ? "time clínico" : "recepção"}
                    </span>
                  ) : null}
                </div>

                {messages.isPending ? (
                  <LoadingState rows={2} />
                ) : messages.isError ? (
                  <ErrorState description={describeApiError(messages.error)} onRetry={() => void messages.refetch()} />
                ) : (
                  <ul className="mt-4 max-h-96 space-y-2 overflow-y-auto">
                    {messages.data.items.map((m) => (
                      <li key={m.id} className={cn("max-w-[85%] rounded-2xl px-3 py-2 text-sm", m.sender === "team" ? "ml-auto bg-primary text-primary-foreground" : "bg-muted")}>
                        {m.body}
                        <span className="mt-1 block text-[11px] opacity-70">{formatListTime(m.createdAt)}{m.sender === "patient" && m.routedTo ? ` · ${m.routedTo === "clinical" ? "encaminhado ao time clínico" : "encaminhado à recepção"}` : ""}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {suggest.data ? (
                  <div role="status" className="mt-4 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2.5 text-sm">
                    <p className="text-xs font-semibold text-muted-foreground">Sugestão da IA ({suggest.data.model})</p>
                    <p className="mt-1">{suggest.data.suggestion}</p>
                    <Button size="sm" className="mt-2" variant="outline" onClick={() => setReply(suggest.data.suggestion)}>
                      Usar sugestão
                    </Button>
                  </div>
                ) : null}

                <div className="mt-4 space-y-1.5">
                  <Label htmlFor="team-reply">Resposta para o paciente</Label>
                  <Textarea id="team-reply" rows={2} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Escreva ou peça uma sugestão à IA" />
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button onClick={() => send.mutate()} disabled={send.isPending || !reply.trim()}>Responder</Button>
                  <Button variant="outline" onClick={() => suggest.mutate()} disabled={suggest.isPending}>
                    {suggest.isPending ? "Gerando sugestão…" : "Sugerir resposta com IA"}
                  </Button>
                </div>
              </section>
            ) : null}
          </div>
        )}
      </div>
    </PageGuard>
  );
}
