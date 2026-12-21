"use client";

import { MenuIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Suspense, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { api, unwrap } from "@/lib/api";
import { useAuth } from "@/lib/auth/auth-provider";
import { canAccessPath, homePathFor } from "@/lib/navigation";
import { TenantSwitcher } from "@/features/platform/tenant-switcher";

import { Brand } from "./brand";
import { NumberStatus } from "./number-status";
import { RealtimeIndicator } from "./realtime-indicator";
import { SidebarNav } from "./sidebar-nav";
import { UserMenu } from "./user-menu";

function NavSkeleton() {
  return (
    <div className="space-y-2 px-3" aria-hidden>
      {Array.from({ length: 6 }, (_, index) => (
        <Skeleton key={index} className="h-8 w-full" />
      ))}
    </div>
  );
}

/**
 * Authenticated layout: sidebar (sheet on mobile), header and the page. Sends users without a
 * session to /login. Always renders `children` (a Next.js requirement for layouts); each page
 * gates its own content with <PageGuard>.
 */
function AppShellInner({ children }: { children: React.ReactNode }) {
  const { state } = useAuth();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const pathname = usePathname();
  const user = state.status === "authenticated" ? state.user : null;
  const inTenant = Boolean(user?.role);

  useEffect(() => {
    if (state.status === "unauthenticated") router.replace("/login");
    else if (user?.mustChangePassword) router.replace("/password");
    // The super admin outside an institution has only /platform.
    else if (user && !user.role && !canAccessPath(user, pathname)) router.replace(homePathFor(user));
  }, [state.status, user, pathname, router]);

  // Inbox counter in the menu (open conversations).
  const inboxTotal = useQuery({
    queryKey: ["inbox", "conversations", "count"],
    queryFn: () => unwrap(api.GET("/v1/conversations", { params: { query: { limit: 1 } } })),
    enabled: inTenant && !user?.mustChangePassword,
    select: (page) => page.total,
    refetchInterval: 60_000,
  }).data;
  const badges = inboxTotal ? { "/inbox": inboxTotal } : undefined;

  return (
    <div className="flex min-h-dvh">
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-md bg-background px-3 py-2 focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:ring-2 focus:ring-ring"
      >
        Pular para o conteúdo
      </a>

      <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col overflow-y-auto border-r bg-sidebar lg:flex">
        <Link
          href={user ? homePathFor(user) : "/"}
          className="px-6 py-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <Brand />
        </Link>
        {user ? <>
            {user.kind === "platform_admin" ? <TenantSwitcher user={user} /> : null}
            <SidebarNav user={user} badges={badges} />
          </> : <NavSkeleton />}
        <div className="mt-auto space-y-3 p-3">
          {user ? (
            <div className="flex items-center justify-between gap-2">
              <UserMenu user={user} />
              <RealtimeIndicator compact />
            </div>
          ) : null}
          {inTenant ? <NumberStatus /> : null}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background/95 px-3 backdrop-blur lg:hidden">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Abrir menu" disabled={!user}>
                <MenuIcon aria-hidden />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 bg-sidebar p-0">
              <SheetHeader className="border-b">
                <SheetTitle>
                  <Brand />
                </SheetTitle>
                <SheetDescription className="sr-only">Navegação do painel</SheetDescription>
              </SheetHeader>
              <div className="overflow-y-auto py-2">
                {user ? <>
                    {user.kind === "platform_admin" ? <TenantSwitcher user={user} /> : null}
                    <SidebarNav user={user} badges={badges} onNavigate={() => setMobileOpen(false)} />
                  </> : null}
              </div>
              {inTenant ? (
                <div className="mt-auto p-3">
                  <NumberStatus />
                </div>
              ) : null}
            </SheetContent>
          </Sheet>
          <Brand />
          <div className="ml-auto flex items-center gap-2">
            {user ? (
              <>
                <RealtimeIndicator />
                <UserMenu user={user} />
              </>
            ) : (
              <Skeleton className="h-8 w-32" aria-hidden />
            )}
          </div>
        </header>

        <main id="conteudo" tabIndex={-1} className="flex-1 p-4 focus:outline-none sm:p-6 lg:p-7">
          {children}
        </main>
      </div>
    </div>
  );
}

/**
 * Next 16 (cacheComponents) refuses URL data (`usePathname`) in a Client Component outside
 * <Suspense> during prerender; the shell streams in after the static fallback.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <AppShellInner>{children}</AppShellInner>
    </Suspense>
  );
}
