"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronDownIcon, ChevronUpIcon, HistoryIcon, SparklesIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { api, describeApiError, unwrap } from "@/lib/api";
import { actionErrorMessage } from "@/features/inbox/errors";
import { formatListTime } from "@/features/inbox/format";

import { clinicalKeys } from "./query-keys";
import { useInvalidate } from "./use-invalidate";

function SummaryList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="rounded-xl border border-ai-border/70 bg-card/80 px-3 py-2.5">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</p>
      {items.length ? (
        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-sm">
          {items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">Nenhum item.</p>
      )}
    </div>
  );
}

export function PreConsultSummaryCard({ pid }: { pid: string }) {
  const invalidate = useInvalidate();
  const [showHistory, setShowHistory] = useState(false);
  const list = useQuery({
    queryKey: clinicalKeys.preConsult(pid),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/pre-consult-summary", { params: { path: { patientContactId: pid } }, signal })),
  });
  const generate = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/clinical/patients/{patientContactId}/pre-consult-summary", { params: { path: { patientContactId: pid } } })),
    onSuccess: () => {
      setShowHistory(false);
      invalidate();
      toast.success("Resumo pré-consulta gerado com IA.");
    },
    onError: (e) => toast.error("Não foi possível gerar o resumo pré-consulta", { description: actionErrorMessage(e) }),
  });

  const items = list.data?.items ?? [];
  const latest = items[0];
  const previous = items.slice(1);

  return (
    <section aria-labelledby="pre-consult-heading" className="rounded-2xl border border-ai-border bg-ai-summary p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-ai text-white" aria-hidden>
            <SparklesIcon className="size-5" />
          </span>
          <div>
            <h3 id="pre-consult-heading" className="font-sans text-[15px] font-semibold">
              Resumo pré-consulta por IA
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Preparação rápida para a consulta: objetivo, histórico relevante, alergias/medicações, exames pendentes e pontos de atenção (sem notas privadas).
            </p>
          </div>
        </div>
        <Button size="sm" onClick={() => generate.mutate()} disabled={generate.isPending}>
          <SparklesIcon aria-hidden />
          {generate.isPending ? "Gerando…" : latest ? "Gerar novamente" : "Gerar resumo pré-consulta com IA"}
        </Button>
      </div>

      <div className="mt-4">
        {list.isPending ? (
          <LoadingState rows={1} />
        ) : list.isError ? (
          <ErrorState description={describeApiError(list.error)} onRetry={() => void list.refetch()} className="bg-card" />
        ) : !latest ? (
          <div className="flex items-start gap-3 rounded-xl border border-dashed border-ai-border bg-card/70 p-4">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-ai-soft text-ai" aria-hidden>
              <SparklesIcon className="size-4" />
            </span>
            <div>
              <p className="text-sm font-medium">Nenhum resumo pré-consulta gerado ainda</p>
              <p className="mt-0.5 text-xs text-muted-foreground">Clique em “Gerar resumo pré-consulta com IA” para preparar a próxima consulta com base no mapa integrado do paciente.</p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-xl border border-ai-border/70 bg-card px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Objetivo</p>
                <span className="text-[11px] text-muted-foreground">
                  {formatListTime(latest.createdAt)} · {latest.model}
                </span>
              </div>
              <p className="mt-1 text-sm leading-relaxed">{latest.analysis.objective}</p>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <SummaryList title="Histórico relevante" items={latest.analysis.relevantHistory} />
              <SummaryList title="Alergias e medicações" items={latest.analysis.allergiesMedications} />
              <SummaryList title="Exames pendentes" items={latest.analysis.pendingExams} />
              <SummaryList title="Pontos de atenção" items={latest.analysis.attentionPoints} />
            </div>
            {previous.length ? (
              <div>
                <Button size="sm" variant="ghost" className="h-7 gap-1 px-2 text-ai hover:bg-ai-soft" aria-expanded={showHistory} onClick={() => setShowHistory((v) => !v)}>
                  <HistoryIcon aria-hidden />
                  {showHistory ? "Ocultar histórico" : `Ver histórico (${previous.length})`}
                  {showHistory ? <ChevronUpIcon aria-hidden /> : <ChevronDownIcon aria-hidden />}
                </Button>
                {showHistory ? (
                  <ul className="mt-2 space-y-2">
                    {previous.map((item) => (
                      <li key={item.id} className="rounded-xl border border-ai-border/70 bg-card px-3 py-2 text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">{formatListTime(item.createdAt)}</span> · {item.analysis.objective}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
