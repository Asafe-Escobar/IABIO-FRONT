"use client";

import { Loader2Icon } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { actionErrorMessage } from "@/features/inbox/errors";

import { useSaveIntegration, type Integration } from "./hooks";
import { PROVIDERS, SECRET_LABELS, type ConfigField } from "./providers";

type Values = {
  config: Record<string, string>;
  /** New value for a secret; empty keeps the current one. */
  secrets: Record<string, string>;
  /** Secrets marked for removal. */
  remove: Record<string, boolean>;
};

function toText(field: ConfigField, value: unknown): string {
  if (value === null || value === undefined) return "";
  if (field.type === "list" && Array.isArray(value)) return value.join(", ");
  return String(value);
}

function fromText(field: ConfigField, text: string): unknown {
  const trimmed = text.trim();
  if (field.type === "number") return trimmed === "" ? null : Number(trimmed);
  if (field.type === "list") return trimmed ? trimmed.split(",").map((item) => item.trim()).filter(Boolean) : [];
  if (trimmed === "") return field.clearable ? null : undefined;
  return trimmed;
}

function ConnectorForm({ integration, onDone }: { integration: Integration; onDone: () => void }) {
  const meta = PROVIDERS[integration.provider];
  const save = useSaveIntegration();
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<Values>({
    defaultValues: {
      config: Object.fromEntries(meta.fields.map((field) => [field.key, toText(field, integration.config[field.key])])),
      secrets: Object.fromEntries(integration.secrets.map((secret) => [secret.key, ""])),
      remove: {},
    },
  });

  const removing = useWatch({ control, name: "remove" });

  const onSubmit = handleSubmit((values) => {
    const config: Record<string, unknown> = {};
    for (const field of meta.fields) {
      const value = fromText(field, values.config[field.key] ?? "");
      if (value !== undefined) config[field.key] = value;
    }
    const secrets: Record<string, string | null> = {};
    for (const secret of integration.secrets) {
      const next = values.secrets[secret.key]?.trim();
      if (next) secrets[secret.key] = next;
      else if (values.remove[secret.key]) secrets[secret.key] = null;
    }
    save.mutate(
      { provider: integration.provider, body: { config, ...(Object.keys(secrets).length ? { secrets } : {}) } },
      {
        onSuccess: () => {
          toast.success(`${meta.title}: configuração salva.`);
          onDone();
        },
        onError: (error) => toast.error("Não foi possível salvar", { description: actionErrorMessage(error) }),
      },
    );
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {meta.fields.map((field) => {
        const id = `cfg-${integration.provider}-${field.key}`;
        const error = errors.config?.[field.key]?.message;
        return (
          <div key={field.key} className="space-y-1.5">
            <Label htmlFor={id}>{field.label}</Label>
            {field.type === "select" ? (
              <select
                id={id}
                {...register(`config.${field.key}`)}
                className="h-9 w-full rounded-md border bg-card px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">Padrão</option>
                {field.options?.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : (
              <Input
                id={id}
                type={field.type === "number" ? "number" : "text"}
                {...register(`config.${field.key}`, {
                  validate: (value) =>
                    !field.pattern || !value?.trim() || field.pattern.value.test(value.trim()) || field.pattern.message,
                })}
                aria-invalid={Boolean(error)}
              />
            )}
            {field.help ? <p className="text-xs text-muted-foreground">{field.help}</p> : null}
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
          </div>
        );
      })}

      {integration.secrets.length ? (
        <fieldset className="space-y-3 border-t pt-4">
          <legend className="text-sm font-semibold">Credenciais</legend>
          <p className="text-xs text-muted-foreground">
            Guardadas criptografadas; nunca são exibidas. Deixe em branco para manter a atual.
          </p>
          {integration.secrets.map((secret) => {
            const id = `secret-${integration.provider}-${secret.key}`;
            return (
              <div key={secret.key} className="space-y-1.5">
                <Label htmlFor={id}>{SECRET_LABELS[secret.key] ?? secret.key}</Label>
                <Input
                  id={id}
                  type="password"
                  autoComplete="off"
                  disabled={Boolean(removing?.[secret.key])}
                  placeholder={secret.set ? `Definida (••••${secret.last4 ?? ""})` : "Não definida"}
                  {...register(`secrets.${secret.key}`)}
                />
                {secret.set ? (
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <input type="checkbox" className="size-3.5 accent-primary" {...register(`remove.${secret.key}`)} />
                    Remover esta credencial
                  </label>
                ) : null}
              </div>
            );
          })}
        </fieldset>
      ) : null}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ConnectorDialog({ integration, onOpenChange }: { integration: Integration | null; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={integration !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{integration ? PROVIDERS[integration.provider].title : ""}</DialogTitle>
          <DialogDescription>{integration ? PROVIDERS[integration.provider].description : ""}</DialogDescription>
        </DialogHeader>
        {integration ? <ConnectorForm key={integration.provider} integration={integration} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}
