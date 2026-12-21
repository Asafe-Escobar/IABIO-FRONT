"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";

import { Brand } from "@/components/layout/brand";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { actionErrorMessage } from "@/features/inbox/errors";
import { api, unwrap } from "@/lib/api";
import { ApiError } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/auth-provider";
import { homePathFor } from "@/lib/navigation";

import { changePasswordSchema, type ChangePasswordValues } from "./password-rule";

const FIELDS = [
  ["currentPassword", "Senha atual", "current-password"],
  ["newPassword", "Nova senha", "new-password"],
  ["confirm", "Confirme a nova senha", "new-password"],
] as const;

function ChangePasswordForm({ email, token, forced }: { email: string; token: string; forced: boolean }) {
  const { switchSession } = useAuth();
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema(email)),
    defaultValues: { currentPassword: "", newPassword: "", confirm: "" },
  });

  const onSubmit = handleSubmit(async ({ currentPassword, newPassword }) => {
    setFormError(null);
    try {
      await unwrap(api.POST("/v1/auth/password", { body: { currentPassword, newPassword } }));
      const user = await switchSession(token);
      router.replace(homePathFor(user));
    } catch (error) {
      if (error instanceof ApiError && error.code === "UNPROCESSABLE" && Array.isArray(error.details)) {
        setError("newPassword", { message: error.message });
      } else if (error instanceof ApiError && error.status === 401) {
        setError("currentPassword", { message: "Senha atual incorreta." });
      } else {
        setFormError(actionErrorMessage(error));
      }
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4" aria-label="Trocar senha">
      {formError ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}
      {FIELDS.map(([name, label, autoComplete]) => (
        <div key={name} className="space-y-2">
          <Label htmlFor={name}>{label}</Label>
          <Input
            id={name}
            type="password"
            autoComplete={autoComplete}
            aria-invalid={errors[name] ? true : undefined}
            aria-describedby={errors[name] ? `${name}-error` : name === "newPassword" ? "password-rule" : undefined}
            {...register(name)}
          />
          {errors[name] ? (
            <p id={`${name}-error`} className="text-sm text-destructive">
              {errors[name].message}
            </p>
          ) : name === "newPassword" ? (
            <p id="password-rule" className="text-xs text-muted-foreground">
              12 ou mais caracteres, com minúscula, maiúscula, número e símbolo, sem o seu e-mail.
            </p>
          ) : null}
        </div>
      ))}
      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
        Salvar nova senha
      </Button>
      {forced ? null : (
        <Button asChild variant="ghost" className="w-full">
          <Link href="/">Cancelar</Link>
        </Button>
      )}
    </form>
  );
}

/** /password: required on the first access (mustChangePassword), optional otherwise. */
export function ChangePasswordScreen() {
  const { state, logout } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (state.status === "unauthenticated") router.replace("/login");
  }, [state.status, router]);

  const forced = state.status === "authenticated" && state.user.mustChangePassword;
  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted/40 p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex justify-center">
          <Brand />
        </div>
        <Card>
          <CardHeader>
            <CardTitle>{forced ? "Crie sua senha" : "Trocar senha"}</CardTitle>
            <CardDescription>
              {forced ? "No primeiro acesso, troque a senha temporária por uma só sua." : "Informe a senha atual e a nova."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {state.status === "authenticated" ? (
              <ChangePasswordForm email={state.user.email} token={state.token} forced={forced} />
            ) : (
              <p role="status" className="text-sm text-muted-foreground">
                Carregando…
              </p>
            )}
          </CardContent>
        </Card>
        {forced ? (
          <Button variant="link" className="w-full" onClick={() => logout("manual")}>
            Sair
          </Button>
        ) : null}
      </div>
    </main>
  );
}
