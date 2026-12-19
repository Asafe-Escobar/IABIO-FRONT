"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { RealtimeStatus } from "@/lib/realtime/events";
import { useRealtimeStatus } from "@/lib/realtime/realtime-provider";
import { cn } from "@/lib/utils";

const LABELS: Record<RealtimeStatus, { label: string; hint: string; dot: string }> = {
  connected: { label: "Tempo real", hint: "Atualizações chegam automaticamente.", dot: "bg-emerald-500" },
  connecting: { label: "Conectando…", hint: "Conectando ao tempo real.", dot: "bg-amber-500" },
  disconnected: {
    label: "Sem tempo real",
    hint: "Conexão perdida. Tentando reconectar; as listas são recarregadas ao voltar.",
    dot: "bg-red-500",
  },
  disabled: { label: "Tempo real desligado", hint: "Modo de demonstração (API simulada).", dot: "bg-muted-foreground" },
};

export function RealtimeIndicator({ compact = false }: { compact?: boolean }) {
  const status = useRealtimeStatus();
  const { label, hint, dot } = LABELS[status];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          role="status"
          className="inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className={cn("size-2 rounded-full", dot)} aria-hidden />
          <span className={compact ? "sr-only" : "hidden sm:inline"}>{label}</span>
          {compact ? null : <span className="sr-only sm:hidden">{label}</span>}
        </span>
      </TooltipTrigger>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  );
}
