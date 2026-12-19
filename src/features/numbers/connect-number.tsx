"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2Icon, Loader2Icon, RefreshCwIcon } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { actionErrorMessage } from "@/features/inbox/errors";
import { useRealtimeEvent } from "@/lib/realtime/realtime-provider";
import { cn } from "@/lib/utils";

import { numbersKeys, useCreateInstance, usePairInstance, type PairingPayload } from "./hooks";

const connectSchema = z
  .object({
    label: z.string().trim().max(100),
    method: z.enum(["qr", "code"]),
    phone: z.string().trim(),
  })
  .refine((values) => values.method === "qr" || /^\+[1-9]\d{7,14}$/.test(values.phone.replace(/[\s()-]/g, "")), {
    path: ["phone"],
    message: "Informe o número com DDI e DDD, ex.: +55 85 99999-1234.",
  });
type ConnectValues = z.infer<typeof connectSchema>;

/** Seconds until `expiresAt`, ticking every second. */
function useSecondsLeft(expiresAt: string | undefined): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!expiresAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);
  return expiresAt ? Math.max(0, Math.round((Date.parse(expiresAt) - now) / 1000)) : 0;
}

function QrImage({ text }: { text: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(text, { margin: 1, width: 256 }).then((url) => active && setSrc(url));
    return () => {
      active = false;
    };
  }, [text]);
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- generated data URL
    <img src={src} alt="QR code para conectar o WhatsApp" width={256} height={256} className="rounded-lg border" />
  ) : (
    <div className="flex size-64 items-center justify-center rounded-lg border">
      <Loader2Icon className="animate-spin text-muted-foreground" aria-hidden />
    </div>
  );
}

function Pairing({
  pairing,
  onRenew,
  renewing,
}: {
  pairing: PairingPayload;
  onRenew: () => void;
  renewing: boolean;
}) {
  const seconds = useSecondsLeft(pairing.expiresAt);
  const expired = seconds === 0;
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      {expired ? (
        <p className="py-8 text-sm text-muted-foreground">{pairing.method === "qr" ? "O QR code expirou." : "O código expirou."}</p>
      ) : pairing.method === "qr" ? (
        <QrImage text={pairing.qr} />
      ) : (
        <p className="rounded-lg border px-6 py-4 font-mono text-3xl font-semibold tracking-[0.3em]" aria-label={`Código ${pairing.code.split("").join(" ")}`}>
          {pairing.code.slice(0, 4)}-{pairing.code.slice(4)}
        </p>
      )}
      <ol className="list-decimal space-y-1 pl-5 text-left text-sm text-muted-foreground">
        <li>No celular, abra o WhatsApp &gt; Aparelhos conectados &gt; Conectar aparelho.</li>
        <li>{pairing.method === "qr" ? "Aponte a câmera para o QR code." : "Toque em “Conectar com número de telefone” e digite o código."}</li>
      </ol>
      <p className={cn("text-xs", expired ? "text-destructive" : "text-muted-foreground")} aria-live="polite">
        {expired ? "Gere um novo para continuar." : `Expira em ${seconds} s · aguardando o celular…`}
      </p>
      <Button type="button" variant="outline" size="sm" disabled={renewing} onClick={onRenew}>
        {renewing ? <Loader2Icon className="animate-spin" aria-hidden /> : <RefreshCwIcon aria-hidden />}
        {pairing.method === "qr" ? "Gerar novo QR" : "Gerar novo código"}
      </Button>
    </div>
  );
}

function ConnectFlow({ onDone }: { onDone: () => void }) {
  const queryClient = useQueryClient();
  const create = useCreateInstance();
  const pair = usePairInstance();
  const [instanceId, setInstanceId] = useState<string | null>(null);
  const [request, setRequest] = useState<{ method: "qr" | "code"; phone?: string } | null>(null);
  const [pairing, setPairing] = useState<PairingPayload | null>(null);
  const [connected, setConnected] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ConnectValues>({ resolver: zodResolver(connectSchema), defaultValues: { label: "", method: "qr", phone: "" } });
  const method = useWatch({ control, name: "method" });

  useRealtimeEvent("instance.updated", (event) => {
    if (event.id !== instanceId || event.status !== "CONNECTED") return;
    setConnected(true);
    setPairing(null);
    void queryClient.invalidateQueries({ queryKey: numbersKeys.all });
    toast.success("Número conectado.");
  });

  const startPairing = (id: string, next: { method: "qr" | "code"; phone?: string }) =>
    pair.mutate(
      { id, ...next },
      {
        onSuccess: setPairing,
        onError: (error) => toast.error("Não foi possível gerar o pareamento", { description: actionErrorMessage(error) }),
      },
    );

  const onSubmit = handleSubmit(async (values) => {
    const next = values.method === "code" ? { method: "code" as const, phone: values.phone.replace(/[\s()-]/g, "") } : { method: "qr" as const };
    setRequest(next);
    try {
      const id = instanceId ?? (await create.mutateAsync(values.label || undefined)).id;
      setInstanceId(id);
      void queryClient.invalidateQueries({ queryKey: numbersKeys.all });
      startPairing(id, next);
    } catch (error) {
      toast.error("Não foi possível criar o número", { description: actionErrorMessage(error) });
    }
  });

  if (connected) {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <CheckCircle2Icon className="size-10 text-success" aria-hidden />
        <p className="font-semibold">Número conectado!</p>
        <p className="text-sm text-muted-foreground">Ele começa na rampa da semana 1, com volume baixo.</p>
        <Button onClick={onDone}>Concluir</Button>
      </div>
    );
  }

  if (pairing && instanceId && request) {
    return <Pairing pairing={pairing} renewing={pair.isPending} onRenew={() => startPairing(instanceId, request)} />;
  }

  const busy = create.isPending || pair.isPending;
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="connect-label">Nome do número (opcional)</Label>
        <Input id="connect-label" placeholder="Comercial 04" maxLength={100} {...register("label")} />
      </div>
      <Controller
        control={control}
        name="method"
        render={({ field }) => (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Como conectar</legend>
            {(
              [
                ["qr", "QR code", "Escaneie com o celular do número."],
                ["code", "Código de pareamento", "Digite um código no celular (sem câmera)."],
              ] as const
            ).map(([value, title, help]) => (
              <label key={value} className={cn("flex cursor-pointer gap-3 rounded-lg border p-3", field.value === value && "border-primary bg-accent")}>
                <input type="radio" name={field.name} value={value} checked={field.value === value} onChange={() => field.onChange(value)} className="mt-1 accent-primary" />
                <span>
                  <span className="block text-sm font-medium">{title}</span>
                  <span className="block text-xs text-muted-foreground">{help}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}
      />
      {method === "code" ? (
        <div className="space-y-1.5">
          <Label htmlFor="connect-phone">Número do WhatsApp</Label>
          <Input
            id="connect-phone"
            type="tel"
            placeholder="+55 85 99999-1234"
            {...register("phone")}
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? "connect-phone-error" : undefined}
          />
          {errors.phone ? (
            <p id="connect-phone-error" className="text-sm text-destructive">
              {errors.phone.message}
            </p>
          ) : null}
        </div>
      ) : null}
      {busy ? (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          Preparando o pareamento… pode levar até 40 segundos.
        </p>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
          {method === "qr" ? "Gerar QR code" : "Gerar código"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** "Conectar número" (admin): create on the gateway, pair by QR or code, follow `instance.updated`. */
export function ConnectNumber() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Conectar número</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Conectar número</DialogTitle>
            <DialogDescription>O número entra no gateway e começa na rampa de volume.</DialogDescription>
          </DialogHeader>
          {open ? <ConnectFlow onDone={() => setOpen(false)} /> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
