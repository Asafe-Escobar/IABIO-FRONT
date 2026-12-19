"use client";

import { MoreHorizontalIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { components } from "@/lib/api/schema";
import { SOURCE_LABELS, STAGE_LABELS, STAGE_ORDER, scoreTone, type Stage } from "@/lib/domain/opportunity";
import { contactDisplayName } from "@/features/inbox/format";
import { cn } from "@/lib/utils";

export type OpportunityItem = components["schemas"]["OpportunityListItem"];

function OwnerLabel({ item, currentUserId }: { item: OpportunityItem; currentUserId: string }) {
  if (item.ownerType === "human") {
    const name = item.ownerUserId === currentUserId ? "Você" : (item.owner?.name?.split(" ")[0] ?? "Equipe");
    return <span className="font-medium text-success">{name}</span>;
  }
  if (item.stage === "QUALIFIED") return <span className="font-medium text-warning">Aguardando</span>;
  return <span className="font-medium text-ai">IA</span>;
}

export function OpportunityCard({
  item,
  currentUserId,
  onMove,
}: {
  item: OpportunityItem;
  currentUserId: string;
  onMove: (stage: Stage) => void;
}) {
  const name = contactDisplayName(item.contact);
  return (
    <article
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData("text/plain", JSON.stringify({ id: item.id, from: item.stage }));
        event.dataTransfer.effectAllowed = "move";
      }}
      aria-label={`${name}, score ${item.score}`}
      className="cursor-grab rounded-xl bg-card p-4 shadow-xs active:cursor-grabbing"
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="truncate text-[15px] font-semibold">{name}</h3>
        <div className="flex shrink-0 items-center gap-1">
          <span className={cn("rounded-md px-1.5 text-sm font-semibold", scoreTone(item.score))}>
            {item.score > 0 ? item.score : "—"}
          </span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="size-6" aria-label={`Mover ${name} para outra etapa`}>
                <MoreHorizontalIcon aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Mover para</DropdownMenuLabel>
              {STAGE_ORDER.filter((stage) => stage !== item.stage).map((stage) => (
                <DropdownMenuItem key={stage} onSelect={() => onMove(stage)}>
                  {STAGE_LABELS[stage]}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {item.summary ? <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">{item.summary}</p> : null}
      <p className="mt-2 flex items-center justify-between gap-2 text-[13px] text-muted-foreground">
        <span>{item.attribution ? SOURCE_LABELS[item.attribution.source] : "Origem desconhecida"}</span>
        <OwnerLabel item={item} currentUserId={currentUserId} />
      </p>
    </article>
  );
}
