"use client";

import { ErrorState, LoadingState } from "@/components/states/states";
import { describeApiError } from "@/lib/api";
import {
  SOURCE_LABELS,
  STAGE_LABELS,
  STAGE_ORDER,
  type Stage,
} from "@/lib/domain/opportunity";

import { useHandoffThreshold } from "@/features/agent/hooks";

import { useOpportunityDetail } from "./hooks";
import { useStageChange } from "./stage-change";

/** Qualification fields the agent collects (AGENTS.md §1); unknown fields show their raw key. */
export const FIELD_LABELS: Record<string, string> = {
  budget: "Orçamento",
  timeline: "Prazo",
  need: "Necessidade",
  decision_maker: "Decisor",
  city: "Cidade",
};

export function Row({ label, value, tone }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b py-2.5 text-sm last:border-b-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={tone ?? "text-right font-medium"}>{value}</dd>
    </div>
  );
}

/** Right panel of the inbox (docs/design): summary, score, qualification, stage, origin. */
export function LeadPanel({
  opportunityId,
  summary,
  copilot,
}: {
  opportunityId: string | undefined;
  summary: string | null;
  /** Transfer and AI suggestion block (inbox only). */
  copilot?: React.ReactNode;
}) {
  const detail = useOpportunityDetail(opportunityId);
  const threshold = useHandoffThreshold();
  const { changeStage, dialog, isPending } = useStageChange();

  return (
    <aside aria-label="Dados do lead" className="h-full space-y-6 overflow-y-auto bg-card p-5">
      <section className="rounded-xl border border-ai-border bg-ai-summary p-3.5">
        <h3 className="text-[13px] font-semibold text-ai">Resumo da IA</h3>
        <p className="mt-1.5 text-sm whitespace-pre-wrap">{summary || "A IA ainda não gerou um resumo desta conversa."}</p>
      </section>

      {copilot}

      {!opportunityId ? (
        <p className="text-sm text-muted-foreground">Sem oportunidade aberta para este contato.</p>
      ) : detail.isPending ? (
        <LoadingState rows={5} />
      ) : detail.isError ? (
        <ErrorState description={describeApiError(detail.error)} onRetry={() => void detail.refetch()} />
      ) : (
        <>
          <section>
            <div className="flex items-baseline justify-between">
              <h3 className="text-[13px] font-semibold text-muted-foreground">Score de qualificação</h3>
              <p className="font-heading text-3xl font-semibold">
                {detail.data.score}
                <span className="text-sm text-muted-foreground">/100</span>
              </p>
            </div>
            <div
              className="relative mt-2 h-2 rounded-full bg-muted"
              role="meter"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={detail.data.score}
              aria-label="Score de qualificação"
            >
              <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(detail.data.score, 100)}%` }} />
              <div className="absolute -top-1 h-4 w-0.5 bg-foreground" style={{ left: `${threshold}%` }} aria-hidden />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Limite para transferir: {threshold} ·{" "}
              {detail.data.score >= threshold ? "pronto para o atendente" : "ainda qualificando"}
            </p>
          </section>

          <section>
            <h3 className="text-[13px] font-semibold text-muted-foreground">Qualificação</h3>
            {detail.data.qualifications.length ? (
              <dl className="mt-1">
                {detail.data.qualifications.map((item) => (
                  <Row key={item.id} label={FIELD_LABELS[item.field] ?? item.field} value={item.value} />
                ))}
              </dl>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">Nenhum critério coletado ainda.</p>
            )}
          </section>

          <section>
            <label htmlFor="lead-stage" className="text-[13px] font-semibold text-muted-foreground">
              Etapa no pipeline
            </label>
            <select
              id="lead-stage"
              value={detail.data.stage}
              disabled={isPending}
              onChange={(event) => changeStage(detail.data.id, event.target.value as Stage)}
              className="mt-1.5 h-9 w-full rounded-md border bg-card px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {STAGE_ORDER.map((stage) => (
                <option key={stage} value={stage}>
                  {STAGE_LABELS[stage]}
                </option>
              ))}
            </select>
            {dialog}
          </section>

          <section>
            <h3 className="text-[13px] font-semibold text-muted-foreground">Origem</h3>
            <dl className="mt-1">
              <Row label="Plataforma" value={detail.data.attribution ? SOURCE_LABELS[detail.data.attribution.source] : "—"} />
              <Row
                label="Campanha"
                value={detail.data.attribution?.utmCampaign ?? detail.data.attribution?.campaignId ?? "—"}
              />
              <Row label="Anúncio" value={detail.data.attribution?.headline ?? detail.data.attribution?.adId ?? "—"} />
            </dl>
          </section>
        </>
      )}
    </aside>
  );
}
