"use client";

import { Loader2Icon } from "lucide-react";
import { useState } from "react";

import { QrImage } from "@/components/qr-image";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, describeApiError } from "@/lib/api/client";
import type { SessionUser } from "@/lib/api/types";
import { useAuth, type LoginOutcome } from "@/lib/auth/auth-provider";

function totpErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) return "Código inválido ou expirado. Confira o app e tente de novo.";
  if (error instanceof ApiError && error.code === "RATE_LIMITED") return "Muitas tentativas. Aguarde alguns minutos.";
  return describeApiError(error);
}

/** Super admin second factor; on the first login, enrol the authenticator app first. */
export function TotpStep({
  challenge,
  onBack,
  onSuccess,
}: {
  challenge: Extract<LoginOutcome, { status: "totp" }>;
  onBack: () => void;
  onSuccess?: (user: SessionUser) => void;
}) {
  const { verifyTotp } = useAuth();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const valid = /^\d{6}$/.test(code);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid || pending) return;
    setPending(true);
    setError(null);
    try {
      onSuccess?.(await verifyTotp(challenge.challengeToken, code));
    } catch (cause) {
      setError(totpErrorMessage(cause));
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4" aria-label="Verificação em duas etapas">
      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {challenge.setup ? (
        <div className="space-y-3 text-sm">
          <p>Ative a verificação em duas etapas: escaneie o QR code com um app autenticador (Google Authenticator, 1Password, Authy).</p>
          <div className="flex justify-center">
            <QrImage text={challenge.setup.otpauthUrl} label="QR code do app autenticador" size={192} />
          </div>
          <p className="text-xs text-muted-foreground">
            Sem câmera? Digite a chave: <code className="break-all font-mono text-foreground">{challenge.setup.secret}</code>
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Digite o código de 6 dígitos do seu app autenticador.</p>
      )}
      <div className="space-y-2">
        <Label htmlFor="totp-code">Código de verificação</Label>
        <Input
          id="totp-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          maxLength={6}
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
          className="font-mono tracking-[0.4em]"
        />
      </div>
      <Button type="submit" className="w-full" disabled={!valid || pending}>
        {pending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
        Verificar
      </Button>
      <Button type="button" variant="ghost" className="w-full" onClick={onBack}>
        Voltar
      </Button>
    </form>
  );
}
