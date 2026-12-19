"use client";

import { useState } from "react";

import { env } from "@/lib/env";
import type { InstanceUpdated } from "@/lib/realtime/events";
import { useRealtimeEvent } from "@/lib/realtime/realtime-provider";
import { cn } from "@/lib/utils";

const STATUS: Record<InstanceUpdated["status"], { label: string; dot: string }> = {
  CONNECTED: { label: "saudável", dot: "bg-emerald-500" },
  PAIRING: { label: "pareando", dot: "bg-amber-500" },
  PAUSED: { label: "pausado", dot: "bg-amber-500" },
  DISCONNECTED: { label: "desconectado", dot: "bg-red-500" },
  BLOCKED_OR_LOGGED_OUT: { label: "bloqueado", dot: "bg-red-500" },
};

/**
 * "Número em uso" box (docs/design). The API has no instances route yet: the status comes from
 * `instance.updated` events; in mock mode a sample number is shown. TODO(api): GET instances.
 */
export function NumberStatus() {
  const [instance, setInstance] = useState<InstanceUpdated | null>(
    env.apiMocking ? { id: "mock", status: "CONNECTED", label: "Comercial 01" } : null,
  );
  useRealtimeEvent("instance.updated", setInstance);
  const status = instance ? STATUS[instance.status] : null;

  return (
    <div className="rounded-xl bg-muted/70 px-3 py-2.5 text-xs">
      <p className="text-muted-foreground">Número em uso</p>
      <p className="mt-1 flex items-center gap-2 text-sm text-foreground">
        <span className={cn("size-2 rounded-full", status?.dot ?? "bg-muted-foreground")} aria-hidden />
        {instance ? `${instance.label ?? instance.phone ?? "Número"} · ${status!.label}` : "Sem status ainda"}
      </p>
    </div>
  );
}
