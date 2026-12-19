"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "@/lib/api";
import { useRealtimeEvent } from "@/lib/realtime/realtime-provider";
import { inboxKeys } from "@/features/inbox/query-keys";

export const handoffKeys = {
  all: ["handoffs"] as const,
  pending: () => [...handoffKeys.all, "pending"] as const,
};

/** Pending handoffs (the queue behind "Aguardando humano"). */
export function usePendingHandoffs() {
  return useQuery({
    queryKey: handoffKeys.pending(),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/handoffs", { params: { query: { scope: "pending", limit: 100 } }, signal })),
  });
}

export function usePendingHandoffFor(conversationId: string) {
  return usePendingHandoffs().data?.items.find((handoff) => handoff.conversationId === conversationId);
}

function invalidateAfterHandoff(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: handoffKeys.all });
  void queryClient.invalidateQueries({ queryKey: inboxKeys.all });
  void queryClient.invalidateQueries({ queryKey: ["opportunities"] });
}

/** Accepting makes the user the owner, the conversation human and the stage WITH_HUMAN. */
export function useAcceptHandoff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => unwrap(api.POST("/v1/handoffs/{id}/accept", { params: { path: { id } } })),
    onSettled: () => invalidateAfterHandoff(queryClient),
  });
}

/** Keeps the queue fresh: new handoffs and acceptances by other attendants. */
export function useHandoffRealtime() {
  const queryClient = useQueryClient();
  useRealtimeEvent("handoff.created", () => invalidateAfterHandoff(queryClient));
  useRealtimeEvent("handoff.accepted", () => invalidateAfterHandoff(queryClient));
}
