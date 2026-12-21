import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "@/lib/api";
import type { components, paths } from "@/lib/api/schema";
import { useAuth } from "@/lib/auth/auth-provider";

type Body<P extends keyof paths, M extends "post" | "patch"> = paths[P][M] extends {
  requestBody?: { content: { "application/json": infer B } };
}
  ? B
  : never;

export type PlatformTenant = Awaited<ReturnType<typeof listTenants>>["items"][number];
export type TenantInput = Body<"/v1/platform/tenants", "post">;
export type TenantPatch = Body<"/v1/platform/tenants/{id}", "patch">;
export type MasterInput = Body<"/v1/platform/tenants/{id}/master", "post">;
export type AuditEntry = Awaited<ReturnType<typeof listAudit>>["items"][number];
export type PlatformMetrics = Awaited<ReturnType<typeof getMetrics>>;
export type TenantStatus = components["schemas"]["Session"]["activeTenant"] extends infer T
  ? NonNullable<T> extends { status: infer S }
    ? S
    : never
  : never;

export const platformKeys = {
  all: ["platform"] as const,
  tenants: () => [...platformKeys.all, "tenants"] as const,
  metrics: () => [...platformKeys.all, "metrics"] as const,
  audit: (tenantId: string | null, offset: number) => [...platformKeys.all, "audit", tenantId, offset] as const,
};

const listTenants = () => unwrap(api.GET("/v1/platform/tenants"));
const getMetrics = () => unwrap(api.GET("/v1/platform/metrics"));
const listAudit = (tenantId: string | null, offset: number, limit: number) =>
  unwrap(api.GET("/v1/platform/audit-log", { params: { query: { ...(tenantId ? { tenantId } : {}), limit, offset } } }));

export function useTenants() {
  return useQuery({ queryKey: platformKeys.tenants(), queryFn: listTenants });
}

export function usePlatformMetrics() {
  return useQuery({ queryKey: platformKeys.metrics(), queryFn: getMetrics });
}

export const AUDIT_PAGE_SIZE = 50;

export function useAuditLog(tenantId: string | null, offset: number) {
  return useQuery({
    queryKey: platformKeys.audit(tenantId, offset),
    queryFn: () => listAudit(tenantId, offset, AUDIT_PAGE_SIZE),
    placeholderData: keepPreviousData,
  });
}

function useInvalidatePlatform() {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries({ queryKey: platformKeys.all });
}

export function useCreateTenant() {
  const invalidate = useInvalidatePlatform();
  return useMutation({
    mutationFn: (body: TenantInput) => unwrap(api.POST("/v1/platform/tenants", { body })),
    onSuccess: invalidate,
  });
}

export function useUpdateTenant() {
  const invalidate = useInvalidatePlatform();
  return useMutation({
    mutationFn: ({ id, ...body }: TenantPatch & { id: string }) =>
      unwrap(api.PATCH("/v1/platform/tenants/{id}", { params: { path: { id } }, body })),
    onSuccess: invalidate,
  });
}

/** The temporary password comes back once: it lives only in the dialog's state. */
export function useCreateMaster() {
  const invalidate = useInvalidatePlatform();
  return useMutation({
    mutationFn: ({ tenantId, ...body }: MasterInput & { tenantId: string }) =>
      unwrap(api.POST("/v1/platform/tenants/{id}/master", { params: { path: { id: tenantId } }, body })),
    onSuccess: invalidate,
  });
}

/** Enter an institution (or leave it): new token, clean cache, socket reconnects with it. */
export function useEnterTenant() {
  const { switchSession } = useAuth();
  return useMutation({
    mutationFn: async (tenantId: string) => {
      const { accessToken } = await unwrap(api.POST("/v1/platform/tenants/{id}/enter", { params: { path: { id: tenantId } } }));
      return switchSession(accessToken);
    },
  });
}

export function useExitTenant() {
  const { switchSession } = useAuth();
  return useMutation({
    mutationFn: async () => {
      const { accessToken } = await unwrap(api.POST("/v1/platform/exit"));
      return switchSession(accessToken);
    },
  });
}
