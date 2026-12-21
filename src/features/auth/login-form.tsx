"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2Icon } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, describeApiError } from "@/lib/api/client";
import type { SessionUser } from "@/lib/api/types";
import { useAuth, type LoginOutcome } from "@/lib/auth/auth-provider";

import { TotpStep } from "./totp-step";

export const loginSchema = z.object({
  email: z.string().trim().min(1, "Informe o e-mail.").pipe(z.email("Informe um e-mail válido.")),
  password: z.string().min(1, "Informe a senha.").max(256, "Senha muito longa."),
});

export type LoginValues = z.infer<typeof loginSchema>;

export function loginErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) return "E-mail ou senha incorretos.";
  if (error instanceof ApiError && error.code === "TENANT_SUSPENDED") {
    return "Sua instituição está suspensa. Fale com o suporte da plataforma.";
  }
  if (error instanceof ApiError && error.code === "RATE_LIMITED") {
    return "Muitas tentativas de login. Aguarde alguns minutos e tente de novo.";
  }
  return describeApiError(error);
}

export function LoginForm({ onSuccess }: { onSuccess?: (user: SessionUser) => void }) {
  const [challenge, setChallenge] = useState<Extract<LoginOutcome, { status: "totp" }> | null>(null);
  if (challenge) return <TotpStep challenge={challenge} onBack={() => setChallenge(null)} onSuccess={onSuccess} />;
  return <PasswordStep onSuccess={onSuccess} onChallenge={setChallenge} />;
}

function PasswordStep({
  onSuccess,
  onChallenge,
}: {
  onSuccess?: (user: SessionUser) => void;
  onChallenge: (challenge: Extract<LoginOutcome, { status: "totp" }>) => void;
}) {
  const { login } = useAuth();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const outcome = await login({ email: values.email.toLowerCase(), password: values.password });
      if (outcome.status === "totp") onChallenge(outcome);
      else onSuccess?.(outcome.user);
    } catch (error) {
      setFormError(loginErrorMessage(error));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4" aria-label="Entrar no painel">
      {formError ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor="email">E-mail</Label>
        <Input
          id="email"
          type="email"
          autoComplete="username"
          inputMode="email"
          autoFocus
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? "email-error" : undefined}
          {...register("email")}
        />
        {errors.email ? (
          <p id="email-error" className="text-sm text-destructive">
            {errors.email.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="password">Senha</Label>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          aria-invalid={errors.password ? true : undefined}
          aria-describedby={errors.password ? "password-error" : undefined}
          {...register("password")}
        />
        {errors.password ? (
          <p id="password-error" className="text-sm text-destructive">
            {errors.password.message}
          </p>
        ) : null}
      </div>

      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
        {isSubmitting ? "Entrando…" : "Entrar"}
      </Button>
    </form>
  );
}
