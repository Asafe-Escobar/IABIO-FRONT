"use client";

import { Loader2Icon, LogOutIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { actionErrorMessage } from "@/features/inbox/errors";
import type { SessionUser } from "@/lib/api/types";
import { HOME_PATH, PLATFORM_HOME_PATH } from "@/lib/navigation";

import { useEnterTenant, useExitTenant, useTenants } from "./hooks";

/** Super admin: which institution the session acts in (every entry is audited by the API). */
export function TenantSwitcher({ user }: { user: SessionUser }) {
  const router = useRouter();
  const tenants = useTenants();
  const enter = useEnterTenant();
  const exit = useExitTenant();
  const busy = enter.isPending || exit.isPending;
  const onError = (error: unknown) => toast.error("Não foi possível trocar de instituição", { description: actionErrorMessage(error) });

  return (
    <div className="mx-3 mb-3 space-y-2 rounded-lg border bg-background p-2.5">
      <label htmlFor="tenant-switcher" className="block text-xs font-medium text-muted-foreground">
        Instituição ativa
      </label>
      <div className="flex items-center gap-1.5">
        <select
          id="tenant-switcher"
          className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm disabled:opacity-60"
          value={user.activeTenant?.id ?? ""}
          disabled={busy || tenants.isPending}
          onChange={(event) => {
            const id = event.target.value;
            if (!id) return;
            enter.mutate(id, { onSuccess: () => router.push(HOME_PATH), onError });
          }}
        >
          <option value="">{user.activeTenant ? "—" : "Nenhuma (plataforma)"}</option>
          {tenants.data?.items.map((tenant) => (
            <option key={tenant.id} value={tenant.id} disabled={tenant.status === "suspended"}>
              {tenant.name}
              {tenant.status === "suspended" ? " (suspensa)" : ""}
            </option>
          ))}
          {user.activeTenant && !tenants.data?.items.some((tenant) => tenant.id === user.activeTenant?.id) ? (
            <option value={user.activeTenant.id}>{user.activeTenant.name}</option>
          ) : null}
        </select>
        {busy ? <Loader2Icon className="size-4 animate-spin text-muted-foreground" aria-label="Trocando de instituição" /> : null}
      </div>
      {user.activeTenant ? (
        <Button
          variant="ghost"
          size="sm"
          className="h-7 w-full justify-start px-1.5 text-xs"
          disabled={busy}
          onClick={() => exit.mutate(undefined, { onSuccess: () => router.push(PLATFORM_HOME_PATH), onError })}
        >
          <LogOutIcon aria-hidden />
          Sair da instituição
        </Button>
      ) : null}
    </div>
  );
}
