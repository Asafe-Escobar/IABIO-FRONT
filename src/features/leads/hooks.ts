"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "@/lib/api";
import type { Opportunity } from "@/lib/api/types";
import type { Stage } from "@/lib/domain/opportunity";

export const leadKeys = {
  detail: (id: string) => ["opportunities", "detail", id] as const,
};

export function useOpportunityDetail(id: string | undefined) {
  return useQuery({
    queryKey: leadKeys.detail(id ?? "none"),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/opportunities/{id}", { params: { path: { id: id! } }, signal })),
    enabled: Boolean(id),
    staleTime: 30_000,
  });
}

/** Refreshes every opportunity cache (pipeline columns, detail, inbox) after a change. */
export function invalidateOpportunity(queryClient: ReturnType<typeof useQueryClient>, opportunity: Opportunity) {
  void queryClient.invalidateQueries({ queryKey: ["opportunities"] });
  void queryClient.invalidateQueries({ queryKey: leadKeys.detail(opportunity.id) });
}

export function useChangeStage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, stage, reason }: { id: string; stage: Stage; reason?: string }) =>
      unwrap(
        api.PATCH("/v1/opportunities/{id}/stage", {
          params: { path: { id } },
          body: { stage, ...(reason ? { reason } : {}) },
        }),
      ),
    onSuccess: (opportunity) => invalidateOpportunity(queryClient, opportunity),
  });
}
