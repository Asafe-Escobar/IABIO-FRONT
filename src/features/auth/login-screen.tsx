"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Brand } from "@/components/layout/brand";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/auth/auth-provider";
import { clearLogoutReason, peekLogoutReason } from "@/lib/auth/session-storage";
import { homePathFor } from "@/lib/navigation";

import { LoginForm } from "./login-form";

function ExpiredNotice() {
  // Read once on mount (this component only renders on the client), clear afterwards.
  const [reason] = useState(peekLogoutReason);
  useEffect(() => clearLogoutReason(), []);
  if (reason !== "expired") return null;
  return (
    <Alert role="status">
      <AlertDescription>Sua sessão expirou. Entre novamente para continuar.</AlertDescription>
    </Alert>
  );
}

export function LoginScreen() {
  const { state } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (state.status === "authenticated") router.replace(state.user.mustChangePassword ? "/password" : homePathFor(state.user));
  }, [state, router]);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted/40 p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex justify-center">
          <Brand />
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Entrar</CardTitle>
            <CardDescription>Acesse o painel de atendimento com seu e-mail e senha.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {state.status === "unauthenticated" ? (
              <>
                <ExpiredNotice />
                <LoginForm />
              </>
            ) : (
              <div role="status" aria-live="polite" className="space-y-4">
                <span className="sr-only">Carregando…</span>
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
              </div>
            )}
          </CardContent>
        </Card>
        {/* Inline env check so production builds drop this branch (and the demo password). */}
        {process.env.NEXT_PUBLIC_API_MOCKING === "enabled" ? (
          <p className="text-center text-xs text-muted-foreground">
            Modo de demonstração: use admin@iabio.dev, gestor@iabio.dev ou atendente@iabio.dev com a senha{" "}
            <code className="font-mono">iabio123</code>.
          </p>
        ) : null}
      </div>
    </main>
  );
}
