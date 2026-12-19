"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "@/lib/api";
import type { components } from "@/lib/api/schema";
import { useAuth } from "@/lib/auth/auth-provider";
import { HANDOFF_THRESHOLD } from "@/lib/domain/opportunity";

export type AgentProfile = components["schemas"]["AgentProfile"];
export type AgentProfileInput = components["schemas"]["AgentProfileInput"];
export type AiSettings = components["schemas"]["AiSettings"];

export const agentKeys = {
  profile: ["brain", "profile"] as const,
  canary: ["brain", "profile", "canary"] as const,
  settings: ["settings", "ai"] as const,
};

export function useAgentProfile() {
  return useQuery({
    queryKey: agentKeys.profile,
    queryFn: ({ signal }) => unwrap(api.GET("/v1/brain/profile", { signal })),
  });
}

export function useCanary() {
  return useQuery({
    queryKey: agentKeys.canary,
    queryFn: ({ signal }) => unwrap(api.GET("/v1/brain/profile/canary", { signal })),
    select: (data) => data.canary,
  });
}

export function useAiSettings(enabled = true) {
  return useQuery({
    queryKey: agentKeys.settings,
    queryFn: ({ signal }) => unwrap(api.GET("/v1/settings/ai", { signal })),
    enabled,
  });
}

/**
 * Score for handing a lead to a human. GET /v1/settings/ai is admin/manager only; attendants
 * see the default. TODO(api): expose the threshold to agents.
 */
export function useHandoffThreshold(): number {
  const { state } = useAuth();
  const canRead = state.status === "authenticated" && state.user.role !== "agent";
  return useAiSettings(canRead).data?.handoffThreshold ?? HANDOFF_THRESHOLD;
}

function useInvalidateAgent() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["brain"] });
    void queryClient.invalidateQueries({ queryKey: ["settings"] });
  };
}

export function useSaveProfile() {
  const invalidate = useInvalidateAgent();
  return useMutation({
    mutationFn: (profile: AgentProfileInput) => unwrap(api.PUT("/v1/brain/profile", { body: { profile } })),
    onSuccess: invalidate,
  });
}

export function useStartCanary() {
  const invalidate = useInvalidateAgent();
  return useMutation({
    mutationFn: (profile: AgentProfileInput) =>
      unwrap(api.PUT("/v1/brain/profile/canary", { body: { profile, percent: 10 } })),
    onSuccess: invalidate,
  });
}

export function useEndCanary() {
  const invalidate = useInvalidateAgent();
  return useMutation({
    mutationFn: () => unwrap(api.DELETE("/v1/brain/profile/canary")),
    onSuccess: invalidate,
  });
}

/** Makes the canary version the active profile for every conversation. */
export function usePromoteCanary() {
  const invalidate = useInvalidateAgent();
  return useMutation({
    mutationFn: (version: number) =>
      unwrap(api.POST("/v1/brain/profile/versions/{version}/activate", { params: { path: { version } } })),
    onSuccess: invalidate,
  });
}

export function useUpdateAiSettings() {
  const invalidate = useInvalidateAgent();
  return useMutation({
    mutationFn: (body: { enabled?: boolean; handoffThreshold?: number }) => unwrap(api.PUT("/v1/settings/ai", { body })),
    onSuccess: invalidate,
  });
}

export function usePlayground() {
  return useMutation({
    mutationFn: (history: { role: "lead" | "ai"; text: string }[]) =>
      unwrap(api.POST("/v1/brain/playground", { body: { history } })),
  });
}
