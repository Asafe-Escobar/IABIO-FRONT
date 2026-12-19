"use client";

import { useState } from "react";

import { statusLabel } from "@/features/numbers/format";
import { useInstances } from "@/features/numbers/hooks";
import { useAuth } from "@/lib/auth/auth-provider";
import type { InstanceUpdated } from "@/lib/realtime/events";
import { useRealtimeEvent } from "@/lib/realtime/realtime-provider";
import { cn } from "@/lib/utils";

const DOTS: Record<string, string> = {
  healthy: "bg-emerald-500",
  ramp: "bg-primary",
  braked: "bg-amber-500",
  paused: "bg-red-500",
  reserve: "bg-muted-foreground",
};

const EVENT_STATUS: Record<InstanceUpdated["status"], { label: string; dot: string }> = {
  CONNECTED: { label: "conectado", dot: "bg-emerald-500" },
  PAIRING: { label: "pareando", dot: "bg-amber-500" },
  PAUSED: { label: "pausado", dot: "bg-amber-500" },
  DISCONNECTED: { label: "desconectado", dot: "bg-red-500" },
  BLOCKED_OR_LOGGED_OUT: { label: "bloqueado", dot: "bg-red-500" },
};

function Box({ dot, text }: { dot: string; text: string }) {
  return (
    <div className="rounded-xl bg-muted/70 px-3 py-2.5 text-xs">
      <p className="text-muted-foreground">Número em uso</p>
      <p className="mt-1 flex items-center gap-2 text-sm text-foreground">
        <span className={cn("size-2 shrink-0 rounded-full", dot)} aria-hidden />
        <span className="truncate">{text}</span>
      </p>
    </div>
  );
}

/** Managers read GET /v1/instances (first number in use); attendants only get `instance.updated`. */
function FromApi() {
  const instances = useInstances();
  const current = instances.data?.items.find((item) => item.healthStatus !== "reserve");
  if (instances.isError) return <Box dot="bg-muted-foreground" text="Status indisponível" />;
  if (!current) return <Box dot="bg-muted-foreground" text={instances.isPending ? "Carregando…" : "Nenhum número"} />;
  return (
    <Box
      dot={DOTS[current.healthStatus] ?? "bg-muted-foreground"}
      text={`${current.label ?? current.phone ?? "Número"} · ${statusLabel(current).label.toLowerCase()}`}
    />
  );
}

function FromEvents() {
  const [instance, setInstance] = useState<InstanceUpdated | null>(null);
  useRealtimeEvent("instance.updated", setInstance);
  if (!instance) return <Box dot="bg-muted-foreground" text="Sem status ainda" />;
  const status = EVENT_STATUS[instance.status];
  return <Box dot={status.dot} text={`${instance.label ?? instance.phone ?? "Número"} · ${status.label}`} />;
}

export function NumberStatus() {
  const { state } = useAuth();
  if (state.status !== "authenticated") return null;
  return state.user.role === "agent" ? <FromEvents /> : <FromApi />;
}
