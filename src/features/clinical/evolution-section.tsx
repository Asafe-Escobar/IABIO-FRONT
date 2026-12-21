"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { ActivityIcon, HistoryIcon, PrinterIcon, SparklesIcon } from "lucide-react";

import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { api, describeApiError, unwrap } from "@/lib/api";
import { actionErrorMessage } from "@/features/inbox/errors";
import { formatListTime } from "@/features/inbox/format";
import { cn } from "@/lib/utils";

import { usePrintableDocument } from "./printable-document";
import { clinicalKeys, type ClinicalTab } from "./query-keys";
import { useInvalidate } from "./use-invalidate";

const card = "rounded-2xl border bg-card p-5";
const pill = "rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground";
const ALERT_LABELS: Record<string, string> = { info: "Info", warning: "Atenção", critical: "Crítico" };

const TYPE_LABELS: Record<string, string> = {
  appointment: "Consulta",
  clinical_note: "Prontuário",
  measurement: "Composição corporal",
  exam: "Exame",
  prescription: "Receita",
  check_in: "Check-in",
  report: "Relatório",
  evolution_ai: "IA · Evolução",
  ai_analysis: "IA · Análise",
  vital_signs: "Sinais vitais",
  specialty_assessment: "Avaliação por especialidade",
  clinical_document: "Documento clínico",
};
const TYPE_DOT: Record<string, string> = {
  appointment: "bg-sky-500",
  clinical_note: "bg-emerald-500",
  measurement: "bg-amber-500",
  exam: "bg-violet-500",
  prescription: "bg-primary",
  check_in: "bg-teal-500",
  report: "bg-gray-700",
  evolution_ai: "bg-ai",
  ai_analysis: "bg-ai",
  vital_signs: "bg-rose-500",
  specialty_assessment: "bg-cyan-600",
  clinical_document: "bg-orange-500",
};

function EvolutionAiCard({ pid }: { pid: string }) {
  const invalidate = useInvalidate();
  const evolution = useQuery({
    queryKey: clinicalKeys.evolution(pid),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/evolution", { params: { path: { patientContactId: pid } }, signal })),
  });
  const generate = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/clinical/patients/{patientContactId}/evolution", { params: { path: { patientContactId: pid } } })),
    onSuccess: () => {
      invalidate();
      toast.success("Leitura de evolução gerada com IA.");
    },
    onError: (e) => toast.error("Não foi possível gerar a leitura de evolução", { description: actionErrorMessage(e) }),
  });
  const latest = evolution.data?.items[0];
  const previous = evolution.data?.items.slice(1) ?? [];
  return (
    <section aria-labelledby="evolution-ai-heading" className={card}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 id="evolution-ai-heading" className="font-sans text-[15px] font-semibold">Leitura de evolução por IA</h3>
          <p className="mt-1 text-xs text-muted-foreground">Gerada automaticamente a cada check-in ou sob demanda. Apoio à decisão: o profissional valida.</p>
        </div>
        <Button size="sm" variant="outline" onClick={() => generate.mutate()} disabled={generate.isPending}>
          {generate.isPending ? "Gerando…" : "Gerar leitura de evolução agora"}
        </Button>
      </div>
      {evolution.isPending ? (
        <LoadingState rows={2} />
      ) : evolution.isError ? (
        <ErrorState description={describeApiError(evolution.error)} onRetry={() => void evolution.refetch()} />
      ) : !latest ? (
        <EmptyState
          icon={SparklesIcon}
          title="Nenhuma leitura de evolução ainda"
          description="Gere uma leitura por IA para resumir tendências, alertas e próximos passos deste paciente."
          action={
            <Button size="sm" onClick={() => generate.mutate()} disabled={generate.isPending}>
              <SparklesIcon aria-hidden />
              {generate.isPending ? "Gerando…" : "Gerar primeira leitura com IA"}
            </Button>
          }
          className="mt-4 rounded-2xl bg-muted/20"
        />
      ) : (
        <article className="mt-4 rounded-xl border border-primary/30 bg-primary/5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              {latest.source === "check_in" ? "Check-in semanal" : latest.source === "exam" ? "Exame" : latest.source === "measurement" ? "Medida corporal" : "Sob demanda"} · {formatListTime(latest.createdAt)}
            </span>
            <span className={pill}>{latest.model}</span>
          </div>
          <p className="mt-2 text-sm">{latest.analysis.summary}</p>
          {latest.analysis.trends.length ? (
            <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-muted-foreground">
              {latest.analysis.trends.map((t, i) => <li key={i}>{t}</li>)}
            </ul>
          ) : null}
          {latest.analysis.alerts.map((al, i) => (
            <p key={i} className={cn("mt-1.5 text-xs font-medium", al.level === "critical" ? "text-destructive" : al.level === "warning" ? "text-amber-800" : "text-muted-foreground")}>
              {ALERT_LABELS[al.level] ?? al.level}: {al.text}
            </p>
          ))}
          {latest.analysis.nextSteps.length ? <p className="mt-2 text-xs text-muted-foreground">Próximos passos: {latest.analysis.nextSteps.join(" · ")}</p> : null}
        </article>
      )}
      {previous.length ? (
        <div className="mt-4">
          <p className="text-xs font-semibold text-muted-foreground">Leituras anteriores</p>
          <ul className="mt-2 space-y-1.5">
            {previous.map((ev) => (
              <li key={ev.id} className="rounded-lg border px-3 py-2 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{formatListTime(ev.createdAt)}</span> · {ev.analysis.summary}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

export function EvolutionSection({
  pid,
  patientName,
  onNavigate,
}: {
  pid: string;
  patientName: string;
  onNavigate?: (tab: ClinicalTab) => void;
}) {
  const { print, printArea } = usePrintableDocument();
  const timeline = useQuery({
    queryKey: clinicalKeys.timeline(pid),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/timeline", { params: { path: { patientContactId: pid } }, signal })),
  });
  const evolution = useQuery({
    queryKey: clinicalKeys.evolution(pid),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/evolution", { params: { path: { patientContactId: pid } }, signal })),
  });
  const [type, setType] = useState("all");
  const items = (timeline.data?.items ?? []).filter((e) => type === "all" || e.type === type);
  const printSummary = () =>
    print({
      kind: "evolution",
      patientName,
      generatedAt: new Date().toISOString(),
      latest: evolution.data?.items[0] ?? null,
      timeline: timeline.data?.items ?? [],
    });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Leitura de evolução por IA e linha do tempo completa do paciente, prontas para imprimir ou salvar em PDF.</p>
        <Button size="sm" variant="outline" onClick={printSummary} disabled={timeline.isPending || evolution.isPending}>
          <PrinterIcon aria-hidden />
          Imprimir resumo da evolução
        </Button>
      </div>
      {printArea}
      <EvolutionAiCard pid={pid} />
      <section aria-labelledby="timeline-heading" className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 id="timeline-heading" className="font-sans text-[15px] font-semibold">Linha do tempo do paciente</h3>
            <p className="mt-1 text-xs text-muted-foreground">Tudo que aconteceu na jornada: consultas, prontuários da equipe, medidas, exames e anexos, receitas, check-ins, relatórios e IA.</p>
          </div>
          <select aria-label="Filtrar linha do tempo" className="h-9 rounded-md border bg-card px-2 text-sm" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="all">Todos os eventos</option>
            {Object.entries(TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
        {timeline.isPending ? (
          <LoadingState rows={4} />
        ) : timeline.isError ? (
          <ErrorState description={describeApiError(timeline.error)} onRetry={() => void timeline.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={type === "all" ? HistoryIcon : ActivityIcon}
            title="Sem eventos"
            description={type === "all" ? "Ainda não há registros na jornada deste paciente. Eles aparecem aqui conforme consultas, exames e prontuários forem criados." : "Nada nesta categoria ainda."}
            action={
              type !== "all" ? (
                <Button size="sm" variant="outline" onClick={() => setType("all")}>
                  Ver todos os eventos
                </Button>
              ) : onNavigate ? (
                <Button size="sm" variant="outline" onClick={() => onNavigate("notes")}>
                  Escrever primeiro SOAP
                </Button>
              ) : undefined
            }
            className="mt-4 rounded-2xl bg-muted/20"
          />
        ) : (
          <ol className="mt-4 space-y-0">
            {items.map((e) => (
              <li key={`${e.type}-${e.id}`} className="relative flex gap-3 border-l-2 border-muted pb-4 pl-4 last:pb-0">
                <span className={cn("absolute -left-[7px] top-1 size-3 rounded-full", TYPE_DOT[e.type] ?? "bg-muted-foreground")} aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-muted-foreground">{formatListTime(e.at)}</span>
                    <span className={pill}>{TYPE_LABELS[e.type] ?? e.type}</span>
                    {e.status ? <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">{e.status}</span> : null}
                  </div>
                  <p className="mt-0.5 text-sm font-medium">{e.title}</p>
                  {e.detail ? <p className="text-sm text-muted-foreground">{e.detail}</p> : null}
                  {e.professional ? <p className="mt-0.5 text-xs text-muted-foreground">{e.professional}</p> : null}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
