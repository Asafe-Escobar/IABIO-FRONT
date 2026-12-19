"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "@/lib/api";
import type { components } from "@/lib/api/schema";
import { useRealtimeEvent } from "@/lib/realtime/realtime-provider";

export type InstanceHealth = components["schemas"]["InstanceHealth"];
export type HealthEvent = components["schemas"]["InstanceHealthEvent"];

export const numbersKeys = {
  all: ["instances"] as const,
  list: () => [...numbersKeys.all, "list"] as const,
  events: (instanceId: string | null) => [...numbersKeys.all, "events", instanceId ?? "all"] as const,
};

export function useInstances() {
  return useQuery({
    queryKey: numbersKeys.list(),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/instances", { signal })),
    refetchInterval: 60_000,
  });
}

export function useHealthEvents(instanceId: string | null) {
  return useQuery({
    queryKey: numbersKeys.events(instanceId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET("/v1/instances/events", {
          params: { query: { hours: 24, limit: 50, ...(instanceId ? { instanceId } : {}) } },
          signal,
        }),
      ),
    select: (data) => data.items,
  });
}

/** Pause (until resumed) or resume sending on a number. Admin only in the API. */
export function useSetSending() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: "pause" | "resume" }) =>
      action === "pause"
        ? unwrap(api.POST("/v1/instances/{id}/pause", { params: { path: { id } } }))
        : unwrap(api.POST("/v1/instances/{id}/resume", { params: { path: { id } } })),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: numbersKeys.all }),
  });
}

/** Gateway status changes and Number Guard actions arrive as `instance.updated`. */
export function useNumbersRealtime() {
  const queryClient = useQueryClient();
  useRealtimeEvent("instance.updated", () => void queryClient.invalidateQueries({ queryKey: numbersKeys.all }));
}

export type PairingPayload = Awaited<ReturnType<typeof pairInstance>>;

function pairInstance(id: string, body: { method: "qr" | "code"; phone?: string }) {
  return unwrap(api.POST("/v1/instances/{id}/pair", { params: { path: { id } }, body }));
}

/** "Conectar número": create the number on the gateway (admin). */
export function useCreateInstance() {
  return useMutation({
    mutationFn: (label: string | undefined) => unwrap(api.POST("/v1/instances", { body: label ? { label } : {} })),
  });
}

/** Starts pairing; the QR/code is shown once and never cached (it links a device). */
export function usePairInstance() {
  return useMutation({
    mutationFn: ({ id, method, phone }: { id: string; method: "qr" | "code"; phone?: string }) =>
      pairInstance(id, method === "code" ? { method, phone } : { method }),
  });
}
