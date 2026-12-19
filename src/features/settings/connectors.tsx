"use client";

import { Loader2Icon, PlugZapIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { describeApiError } from "@/lib/api";
import { env } from "@/lib/env";
import { actionErrorMessage } from "@/features/inbox/errors";
import { formatListTime } from "@/features/inbox/format";
import { cn } from "@/lib/utils";

import { ConnectorDialog } from "./connector-dialog";
import { useGoogleLeadForm, useIntegrations, useSaveIntegration, useTestIntegration, type Integration } from "./hooks";
import { GROUP_LABELS, PROVIDERS } from "./providers";

export function TestStatus({ status, at, error }: { status: "untested" | "ok" | "error"; at: string | null; error: string | null }) {
  if (status === "untested") return <span className="text-xs text-muted-foreground">Conexão não testada</span>;
  return (
    <span className={cn("text-xs", status === "ok" ? "text-success" : "text-destructive")}>
      {status === "ok" ? "Conexão ok" : `Erro: ${error ?? "falha na conexão"}`}
      {at ? ` · ${formatListTime(at)}` : ""}
    </span>
  );
}

function GoogleLeadFormInfo() {
  const info = useGoogleLeadForm(true).data;
  if (!info) return null;
  return (
    <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-xs break-all">
      Webhook do formulário: <code>{env.apiUrl + info.webhookPath}</code>
      <br />
      Chave (google_key): <code>{info.key}</code>
    </p>
  );
}

function ConnectorCard({ integration, onEdit }: { integration: Integration; onEdit: () => void }) {
  const meta = PROVIDERS[integration.provider];
  const save = useSaveIntegration();
  const test = useTestIntegration();
  return (
    <article className="flex flex-col rounded-2xl border bg-card p-5">
      <div className="flex items-start gap-3">
        <div className="flex-1">
          <p className="text-xs text-muted-foreground">{GROUP_LABELS[integration.group]}</p>
          <h3 className="font-sans text-[15px] font-semibold">{meta.title}</h3>
        </div>
        {integration.configured ? (
          <Switch
            checked={integration.enabled}
            disabled={save.isPending}
            aria-label={`${integration.enabled ? "Desligar" : "Ligar"} ${meta.title}`}
            onCheckedChange={(enabled) =>
              save.mutate(
                { provider: integration.provider, body: { enabled } },
                { onError: (error) => toast.error("Não foi possível alterar", { description: actionErrorMessage(error) }) },
              )
            }
          />
        ) : (
          <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">Não configurado</span>
        )}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{meta.description}</p>
      <div className="mt-2">
        <TestStatus status={integration.lastTestStatus} at={integration.lastTestedAt} error={integration.lastTestError} />
      </div>
      {integration.provider === "google_ads" && integration.configured ? <GoogleLeadFormInfo /> : null}
      <div className="mt-auto flex gap-2 pt-4">
        <Button size="sm" variant="outline" onClick={onEdit}>
          Configurar
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={!integration.configured || test.isPending}
          onClick={() =>
            test.mutate(integration.provider, {
              onSuccess: (result) =>
                result.lastTestStatus === "ok"
                  ? toast.success(`${meta.title}: conexão ok.`)
                  : toast.error(`${meta.title}: falha na conexão`, { description: result.lastTestError ?? undefined }),
              onError: (error) => toast.error("Não foi possível testar", { description: actionErrorMessage(error) }),
            })
          }
        >
          {test.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : <PlugZapIcon aria-hidden />}
          Testar conexão
        </Button>
      </div>
    </article>
  );
}

export function Connectors() {
  const integrations = useIntegrations();
  const [editing, setEditing] = useState<Integration | null>(null);
  if (integrations.isPending) return <LoadingState rows={4} />;
  if (integrations.isError) {
    return <ErrorState description={describeApiError(integrations.error)} onRetry={() => void integrations.refetch()} />;
  }
  return (
    <section aria-labelledby="connectors-heading" className="space-y-3">
      <h2 id="connectors-heading" className="font-sans text-lg font-semibold">
        Conectores
      </h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {integrations.data.map((integration) => (
          <ConnectorCard key={integration.provider} integration={integration} onEdit={() => setEditing(integration)} />
        ))}
      </div>
      <ConnectorDialog integration={editing} onOpenChange={(open) => !open && setEditing(null)} />
    </section>
  );
}
