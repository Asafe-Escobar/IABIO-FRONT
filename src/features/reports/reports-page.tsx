"use client";

import { CheckIcon, ClockIcon, InboxIcon, UsersIcon, type LucideIcon } from "lucide-react";
import { useState } from "react";

import { PageGuard } from "@/components/layout/page-guard";
import { PageHeader } from "@/components/layout/page-header";
import { ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { describeApiError } from "@/lib/api";
import { STAGE_DOT, STAGE_LABELS, STAGE_ORDER } from "@/lib/domain/opportunity";
import { cn } from "@/lib/utils";

import {
  OUTBOUND_STATUS_LABELS,
  REPORT_PRESETS,
  formatDay,
  formatNumber,
  formatUsd,
  periodRange,
  presetDays,
} from "./format";
import { useReportOverview } from "./hooks";

function Kpi({ icon: Icon, iconClass, label, value, hint }: { icon: LucideIcon; iconClass: string; label: string; value: string; hint?: string }) {
  return (
    <div className="flex items-start gap-4 rounded-2xl border bg-card p-5">
      <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-full", iconClass)}>
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="font-heading text-3xl font-semibold">{value}</p>
        {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
      </div>
    </div>
  );
}

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </div>
  );
}

function Panel({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-2xl border bg-card p-5">
      <h2 id={id} className="font-sans text-[15px] font-semibold">
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Overview() {
  const [days, setDays] = useState<number | null>(30);
  const [range, setRange] = useState(() => presetDays(30));
  const valid = range.fromDay !== "" && range.toDay !== "" && range.fromDay <= range.toDay;
  const period = valid ? periodRange(range.fromDay, range.toDay) : null;
  const report = useReportOverview(period);

  const pickPreset = (preset: number) => {
    setDays(preset);
    setRange(presetDays(preset));
  };

  const data = report.data;
  const stages = data
    ? [...STAGE_ORDER.map((stage) => ({ stage, count: data.opportunities.byStage[stage] ?? 0 })), ...Object.entries(data.opportunities.byStage).filter(([stage]) => !STAGE_ORDER.includes(stage as never)).map(([stage, count]) => ({ stage, count, extra: true as const }))]
    : [];

  return (
    <PageGuard>
      <div className="space-y-6">
        <PageHeader title="Relatórios" description="Indicadores do atendimento, do funil e do uso de IA no período." />

        <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border bg-card p-4">
          <div role="group" aria-label="Período" className="flex flex-wrap items-center gap-2">
            {REPORT_PRESETS.map((preset) => (
              <Button key={preset} size="sm" variant={days === preset ? "default" : "outline"} aria-pressed={days === preset} onClick={() => pickPreset(preset)}>
                {preset} dias
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label htmlFor="report-from" className="text-xs">
                De
              </Label>
              <Input
                id="report-from"
                type="date"
                className="h-9 w-40"
                value={range.fromDay}
                max={range.toDay || undefined}
                onChange={(event) => {
                  setDays(null);
                  setRange((current) => ({ ...current, fromDay: event.target.value }));
                }}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="report-to" className="text-xs">
                Até
              </Label>
              <Input
                id="report-to"
                type="date"
                className="h-9 w-40"
                value={range.toDay}
                min={range.fromDay || undefined}
                onChange={(event) => {
                  setDays(null);
                  setRange((current) => ({ ...current, toDay: event.target.value }));
                }}
              />
            </div>
          </div>
        </div>

        {!valid ? (
          <p role="alert" className="text-sm text-destructive">
            A data inicial deve ser igual ou anterior à data final.
          </p>
        ) : report.isPending ? (
          <LoadingState rows={6} />
        ) : report.isError ? (
          <ErrorState description={describeApiError(report.error)} onRetry={() => void report.refetch()} />
        ) : data ? (
          <>
            <p className="text-xs text-muted-foreground">
              Período: {formatDay(range.fromDay)} a {formatDay(range.toDay)}
            </p>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Kpi
                icon={InboxIcon}
                iconClass="bg-ai/10 text-ai"
                label="Conversas"
                value={formatNumber(data.conversations.total)}
                hint={`${formatNumber(data.conversations.byStatus.ai)} com IA · ${formatNumber(data.conversations.byStatus.human)} com atendente · ${formatNumber(data.conversations.byStatus.closed)} encerradas`}
              />
              <Kpi
                icon={UsersIcon}
                iconClass="bg-sky-500/10 text-sky-600"
                label="Leads novos"
                value={formatNumber(data.contacts.new)}
                hint={`${formatNumber(data.contacts.optedOutInPeriod)} opt-out(s) no período`}
              />
              <Kpi
                icon={CheckIcon}
                iconClass="bg-emerald-500/10 text-emerald-600"
                label="Qualificados"
                value={formatNumber(data.opportunities.qualified)}
                hint={`${formatNumber(data.opportunities.total)} oportunidades · ${formatNumber(data.opportunities.won)} ganhas`}
              />
              <Kpi
                icon={ClockIcon}
                iconClass="bg-amber-500/10 text-amber-600"
                label="Handoffs pendentes"
                value={formatNumber(data.handoffs.pending)}
                hint={`${formatNumber(data.handoffs.accepted)} aceitos de ${formatNumber(data.handoffs.total)}`}
              />
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <Panel id="report-messages" title="Mensagens">
                <div className="space-y-3">
                  <StatRow label="Recebidas (leads)" value={formatNumber(data.messages.inbound)} />
                  <StatRow label="Enviadas (total)" value={formatNumber(data.messages.outbound.total)} />
                  <div className="space-y-2 border-t pt-3">
                    {OUTBOUND_STATUS_LABELS.map((status) => (
                      <StatRow key={status.key} label={status.label} value={formatNumber(data.messages.outbound[status.key])} />
                    ))}
                  </div>
                </div>
              </Panel>

              <Panel id="report-pipeline" title="Pipeline por etapa">
                {data.opportunities.total === 0 ? (
                  <p className="text-sm text-muted-foreground">Sem oportunidades no período.</p>
                ) : (
                  <>
                    <div className="space-y-2.5">
                      {stages.map((row) => (
                        <div key={row.stage} className="flex items-center gap-2.5 text-sm">
                          <span
                            className={cn("size-2.5 shrink-0 rounded-full", "extra" in row ? "bg-muted-foreground" : STAGE_DOT[row.stage])}
                            aria-hidden
                          />
                          <span className="flex-1 text-muted-foreground">{"extra" in row ? row.stage : STAGE_LABELS[row.stage]}</span>
                          <span className="font-medium tabular-nums">{formatNumber(row.count)}</span>
                        </div>
                      ))}
                    </div>
                    <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">
                      {formatNumber(data.opportunities.won)} ganhas · {formatNumber(data.opportunities.lost)} perdidas ·{" "}
                      {formatNumber(data.opportunities.disqualified)} desqualificadas
                    </p>
                  </>
                )}
              </Panel>

              <Panel id="report-ai" title="Uso de IA">
                <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
                  <StatRow label="Turnos de IA" value={formatNumber(data.ai.runs)} />
                  <StatRow label="Erros" value={formatNumber(data.ai.errors)} />
                  <StatRow label="Custo no período" value={formatUsd(data.ai.costUsd)} />
                  <StatRow label="Tokens de entrada" value={formatNumber(data.ai.tokensIn)} />
                  <StatRow label="Tokens de saída" value={formatNumber(data.ai.tokensOut)} />
                </div>
              </Panel>
            </div>
          </>
        ) : null}
      </div>
    </PageGuard>
  );
}

export function ReportsPage() {
  return <Overview />;
}
