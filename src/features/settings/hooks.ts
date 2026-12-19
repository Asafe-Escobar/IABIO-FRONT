"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "@/lib/api";
import type { components } from "@/lib/api/schema";

export type Integration = components["schemas"]["Integration"];
export type Provider = Integration["provider"];
export type McpServer = components["schemas"]["McpServer"];
export type McpTool = components["schemas"]["McpTool"];

export const settingsKeys = {
  integrations: ["settings", "integrations"] as const,
  googleLeadForm: ["settings", "integrations", "google-lead-form"] as const,
  mcp: ["settings", "mcp-servers"] as const,
};

export function useIntegrations() {
  return useQuery({
    queryKey: settingsKeys.integrations,
    queryFn: ({ signal }) => unwrap(api.GET("/v1/integrations", { signal })),
    select: (data) => data.items,
  });
}

export function useGoogleLeadForm(enabled: boolean) {
  return useQuery({
    queryKey: settingsKeys.googleLeadForm,
    queryFn: ({ signal }) => unwrap(api.GET("/v1/integrations/google-lead-form", { signal })),
    enabled,
  });
}

function useInvalidate(key: readonly unknown[]) {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries({ queryKey: key });
}

export function useSaveIntegration() {
  const invalidate = useInvalidate(settingsKeys.integrations);
  return useMutation({
    mutationFn: ({
      provider,
      body,
    }: {
      provider: Provider;
      body: { enabled?: boolean; config?: Record<string, unknown>; secrets?: Record<string, string | null> };
    }) => unwrap(api.PUT("/v1/integrations/{provider}", { params: { path: { provider } }, body })),
    onSuccess: invalidate,
  });
}

export function useTestIntegration() {
  const invalidate = useInvalidate(settingsKeys.integrations);
  return useMutation({
    mutationFn: (provider: Provider) =>
      unwrap(api.POST("/v1/integrations/{provider}/test", { params: { path: { provider } } })),
    onSettled: invalidate,
  });
}

export function useDeleteIntegration() {
  const invalidate = useInvalidate(settingsKeys.integrations);
  return useMutation({
    mutationFn: (provider: Provider) =>
      unwrap(api.DELETE("/v1/integrations/{provider}", { params: { path: { provider } } })),
    onSuccess: invalidate,
  });
}

export function useMcpServers() {
  return useQuery({
    queryKey: settingsKeys.mcp,
    queryFn: ({ signal }) => unwrap(api.GET("/v1/mcp-servers", { signal })),
    select: (data) => data.items,
  });
}

export function useCreateMcpServer() {
  const invalidate = useInvalidate(settingsKeys.mcp);
  return useMutation({
    mutationFn: (body: { name: string; url: string; description?: string | null; token?: string | null }) =>
      unwrap(api.POST("/v1/mcp-servers", { body })),
    onSuccess: invalidate,
  });
}

export function useUpdateMcpServer() {
  const invalidate = useInvalidate(settingsKeys.mcp);
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: { enabled?: boolean; token?: string | null } }) =>
      unwrap(api.PATCH("/v1/mcp-servers/{id}", { params: { path: { id } }, body })),
    onSuccess: invalidate,
  });
}

export function useDeleteMcpServer() {
  const invalidate = useInvalidate(settingsKeys.mcp);
  return useMutation({
    mutationFn: (id: string) => unwrap(api.DELETE("/v1/mcp-servers/{id}", { params: { path: { id } } })),
    onSuccess: invalidate,
  });
}

export function useTestMcpServer() {
  const invalidate = useInvalidate(settingsKeys.mcp);
  return useMutation({
    mutationFn: (id: string) => unwrap(api.POST("/v1/mcp-servers/{id}/test", { params: { path: { id } } })),
    onSettled: invalidate,
  });
}

export function useDiscoverMcpTools() {
  const invalidate = useInvalidate(settingsKeys.mcp);
  return useMutation({
    mutationFn: (id: string) => unwrap(api.POST("/v1/mcp-servers/{id}/discover", { params: { path: { id } } })),
    onSettled: invalidate,
  });
}

export function useUpdateMcpTool() {
  const invalidate = useInvalidate(settingsKeys.mcp);
  return useMutation({
    mutationFn: ({ serverId, toolId, body }: { serverId: string; toolId: string; body: { enabled?: boolean; mode?: "read" | "action" } }) =>
      unwrap(api.PATCH("/v1/mcp-servers/{id}/tools/{toolId}", { params: { path: { id: serverId, toolId } }, body })),
    onSuccess: invalidate,
  });
}
