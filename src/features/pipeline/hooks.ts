"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "@/lib/api";
import type { paths } from "@/lib/api/schema";
import type { Stage } from "@/lib/domain/opportunity";
import { useRealtimeEvent } from "@/lib/realtime/realtime-provider";

export type OwnerFilter = "all" | "ai" | "team" | "mine";
type ListQuery = NonNullable<paths["/v1/opportunities"]["get"]["parameters"]["query"]>;

export const COLUMN_LIMIT = 50;

export const pipelineKeys = {
  column: (stage: Stage, owner: OwnerFilter) => ["opportunities", "column", stage, owner] as const,
  stats: () => ["opportunities", "stats"] as const,
};

function ownerQuery(owner: OwnerFilter, userId: string): Partial<ListQuery> {
  if (owner === "ai") return { ownerType: "ai" };
  if (owner === "team") return { ownerType: "human" };
  if (owner === "mine") return { ownerUserId: userId };
  return {};
}

export function useStageColumn(stage: Stage, owner: OwnerFilter, userId: string) {
  return useQuery({
    queryKey: pipelineKeys.column(stage, owner),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET("/v1/opportunities", {
          params: { query: { stage, limit: COLUMN_LIMIT, ...ownerQuery(owner, userId) } },
          signal,
        }),
      ),
  });
}

export function usePipelineStats() {
  return useQuery({
    queryKey: pipelineKeys.stats(),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/opportunities/stats", { signal })),
    refetchInterval: 60_000,
  });
}

/** Any opportunity change (stage, owner, score) refreshes the board and the indicators. */
export function usePipelineRealtime() {
  const queryClient = useQueryClient();
  useRealtimeEvent("opportunity.updated", () => void queryClient.invalidateQueries({ queryKey: ["opportunities"] }));
  useRealtimeEvent("handoff.created", () => void queryClient.invalidateQueries({ queryKey: pipelineKeys.stats() }));
  useRealtimeEvent("handoff.accepted", () => void queryClient.invalidateQueries({ queryKey: pipelineKeys.stats() }));
}
