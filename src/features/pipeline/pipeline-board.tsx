"use client";

import { useState } from "react";

import { PageGuard } from "@/components/layout/page-guard";
import { ErrorState } from "@/components/states/states";
import { Skeleton } from "@/components/ui/skeleton";
import { describeApiError } from "@/lib/api";
import { useCurrentUser } from "@/lib/auth/auth-provider";
import { STAGE_DOT, STAGE_LABELS, STAGE_ORDER, type Stage } from "@/lib/domain/opportunity";
import { useStageChange } from "@/features/leads/stage-change";
import { cn } from "@/lib/utils";

import { COLUMN_LIMIT, usePipelineRealtime, useStageColumn, type OwnerFilter } from "./hooks";
import { OpportunityCard } from "./opportunity-card";
import { StatsCards } from "./stats-cards";

const OWNER_LABELS: Record<OwnerFilter, string> = {
  all: "IA e equipe",
  ai: "IA",
  team: "Equipe",
  mine: "Meus",
};

function Column({
  stage,
  owner,
  onMove,
}: {
  stage: Stage;
  owner: OwnerFilter;
  onMove: (id: string, stage: Stage) => void;
}) {
  const user = useCurrentUser();
  const column = useStageColumn(stage, owner, user.id);
  const [over, setOver] = useState(false);
  const total = column.data?.total;

  return (
    <section
      aria-label={`${STAGE_LABELS[stage]}${total !== undefined ? `, ${total} oportunidades` : ""}`}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        try {
          const { id, from } = JSON.parse(event.dataTransfer.getData("text/plain")) as { id: string; from: Stage };
          if (from !== stage) onMove(id, stage);
        } catch {
          // Not a card from this board.
        }
      }}
      className={cn(
        "flex w-[290px] shrink-0 flex-col self-start rounded-2xl bg-muted p-3 transition-shadow",
        over && "ring-2 ring-primary",
      )}
    >
      <header className="flex items-center gap-2 px-1 pb-3">
        <span className={cn("size-2 rounded-full", STAGE_DOT[stage])} aria-hidden />
        <h2 className="flex-1 font-sans text-[15px] font-semibold">{STAGE_LABELS[stage]}</h2>
        <span className="rounded-full bg-card px-2 text-xs font-semibold">{total ?? "…"}</span>
      </header>
      <div className="space-y-3">
        {column.isPending ? (
          <Skeleton className="h-28 rounded-xl bg-card" />
        ) : column.isError ? (
          <ErrorState description={describeApiError(column.error)} onRetry={() => void column.refetch()} />
        ) : column.data.items.length === 0 ? (
          <p className="px-1 py-4 text-center text-sm text-muted-foreground">Nenhuma oportunidade</p>
        ) : (
          column.data.items.map((item) => (
            <OpportunityCard key={item.id} item={item} currentUserId={user.id} onMove={(to) => onMove(item.id, to)} />
          ))
        )}
        {total !== undefined && total > COLUMN_LIMIT ? (
          <p className="px-1 text-xs text-muted-foreground">Mostrando {COLUMN_LIMIT} de {total}.</p>
        ) : null}
      </div>
    </section>
  );
}

function Board() {
  const [owner, setOwner] = useState<OwnerFilter>("all");
  const { changeStage, dialog } = useStageChange();
  usePipelineRealtime();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[28px] font-semibold">Pipeline</h1>
        <label className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
          Dono
          <select
            value={owner}
            onChange={(event) => setOwner(event.target.value as OwnerFilter)}
            className="h-9 rounded-md border bg-card px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {(Object.keys(OWNER_LABELS) as OwnerFilter[]).map((value) => (
              <option key={value} value={value}>
                {OWNER_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <StatsCards />
      <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-7 lg:px-7">
        {STAGE_ORDER.map((stage) => (
          <Column key={stage} stage={stage} owner={owner} onMove={changeStage} />
        ))}
      </div>
      {dialog}
    </div>
  );
}

export function PipelineBoard() {
  return (
    <PageGuard>
      <Board />
    </PageGuard>
  );
}
