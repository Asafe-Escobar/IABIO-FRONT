"use client";

import { usePathname } from "next/navigation";

import { ForbiddenState, LoadingState } from "@/components/states/states";
import { useAuth } from "@/lib/auth/auth-provider";
import { canAccessPath } from "@/lib/navigation";

/**
 * Wrap the content of every authenticated page with this. It renders nothing private until the
 * session is known and the role may see the page. The guard lives in the page (not the layout)
 * because Next.js requires layouts to always render their children; AppShell handles the
 * redirect to /login.
 */
export function PageGuard({ children }: { children: React.ReactNode }) {
  const { state } = useAuth();
  const pathname = usePathname();

  if (state.status !== "authenticated") return <LoadingState label="Carregando o painel…" />;
  if (state.user.mustChangePassword) return <LoadingState label="Carregando o painel…" />;
  if (!canAccessPath(state.user, pathname)) return <ForbiddenState />;
  return children;
}
