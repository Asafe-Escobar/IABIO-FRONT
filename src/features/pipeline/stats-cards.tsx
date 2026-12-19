"use client";

import { CheckIcon, ClockIcon, InboxIcon, UserRoundIcon, type LucideIcon } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import { usePipelineStats } from "./hooks";

function minutesSince(iso: string): number {
  return Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
}

function formatSeconds(seconds: number): string {
  return seconds < 60 ? `${Math.round(seconds)} s` : `${Math.round(seconds / 60)} min`;
}

function Card({
  icon: Icon,
  iconClass,
  label,
  value,
  extra,
  extraClass,
}: {
  icon: LucideIcon;
  iconClass: string;
  label: string;
  value: React.ReactNode;
  extra?: string;
  extraClass?: string;
}) {
  return (
    <div className="flex items-center gap-4 rounded-2xl bg-card p-5">
      <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-full", iconClass)}>
        <Icon className="size-5" aria-hidden />
      </span>
      <div>
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="font-heading text-3xl font-semibold">
          {value}
          {extra ? <span className={cn("ml-1.5 font-sans text-sm font-medium", extraClass)}>{extra}</span> : null}
        </p>
      </div>
    </div>
  );
}

/** The 4 indicators at the top of the pipeline (docs/design). */
export function StatsCards() {
  const stats = usePipelineStats();
  if (stats.isPending || stats.isError) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" role="status" aria-label="Carregando indicadores">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-24 rounded-2xl" />
        ))}
      </div>
    );
  }
  const data = stats.data;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Card icon={UserRoundIcon} iconClass="bg-accent text-primary" label="Leads hoje" value={data.leadsToday} />
      <Card
        icon={CheckIcon}
        iconClass="bg-warning-soft text-amber-600"
        label="Qualificados pela IA"
        value={data.qualifiedByAiToday}
        extra={data.qualifiedRate !== null ? `${Math.round(data.qualifiedRate * 100)}%` : undefined}
        extraClass="text-success"
      />
      <Card
        icon={ClockIcon}
        iconClass="bg-red-100 text-red-600"
        label="1ª resposta (mediana)"
        value={data.firstResponseMedianSeconds !== null ? formatSeconds(data.firstResponseMedianSeconds) : "—"}
      />
      <Card
        icon={InboxIcon}
        iconClass="bg-ai-soft text-ai"
        label="Aguardando atendente"
        value={data.awaitingHuman}
        extra={data.oldestAwaitingSince ? `há ${minutesSince(data.oldestAwaitingSince)} min` : undefined}
        extraClass="text-warning"
      />
    </div>
  );
}
