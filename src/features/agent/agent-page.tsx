"use client";

import { FlaskConicalIcon, Loader2Icon, PowerIcon } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

import { PageGuard } from "@/components/layout/page-guard";
import { ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { describeApiError } from "@/lib/api";
import { useCurrentUser } from "@/lib/auth/auth-provider";
import { actionErrorMessage } from "@/features/inbox/errors";
import { KnowledgeBase } from "@/features/knowledge/knowledge-base";

import { AGENT_FORM_ID, AgentForm } from "./agent-form";
import {
  useAgentProfile,
  useAiSettings,
  useCanary,
  useEndCanary,
  usePromoteCanary,
  useSaveProfile,
  useStartCanary,
  useUpdateAiSettings,
  type AgentProfile,
  type AiSettings,
} from "./hooks";
import { NumberProtection } from "./number-protection";
import { Playground } from "./playground";
import { toFormValues, toProfileInput, type AgentFormValues } from "./schema";

function AiStatus({ settings, isAdmin }: { settings: AiSettings; isAdmin: boolean }) {
  const update = useUpdateAiSettings();
  return (
    <div
      className={
        settings.enabled
          ? "flex flex-wrap items-center gap-3 rounded-2xl border border-success/20 bg-success-soft px-4 py-3 text-sm"
          : "flex flex-wrap items-center gap-3 rounded-2xl border border-warning/20 bg-warning-soft px-4 py-3 text-sm"
      }
    >
      <PowerIcon className="size-4" aria-hidden />
      <p className="flex-1">
        {settings.enabled ? (
          "A IA está respondendo os leads."
        ) : settings.onboardingSubmitted ? (
          "A IA está desligada: as conversas ficam com a equipe."
        ) : (
          <>
            A IA está desligada até o formulário do cérebro ser enviado.{" "}
            <Link href="/agent/onboarding" className="font-semibold underline">
              Preencher formulário
            </Link>
          </>
        )}
      </p>
      {settings.onboardingSubmitted ? (
        <Link href="/agent/onboarding" className="text-sm font-medium underline">
          Formulário do cérebro
        </Link>
      ) : null}
      {isAdmin ? (
        <label className="flex items-center gap-2 font-medium">
          <Switch
            checked={settings.enabled}
            disabled={update.isPending || (!settings.enabled && !settings.canEnable)}
            onCheckedChange={(enabled) =>
              update.mutate(
                { enabled },
                {
                  onSuccess: () => toast.success(enabled ? "IA ligada." : "IA desligada."),
                  onError: (error) => toast.error("Não foi possível alterar", { description: actionErrorMessage(error) }),
                },
              )
            }
          />
          IA ligada
        </label>
      ) : null}
    </div>
  );
}

function CanaryBanner({ version, percent }: { version: number; percent: number }) {
  const end = useEndCanary();
  const promote = usePromoteCanary();
  const busy = end.isPending || promote.isPending;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-ai-border bg-ai-summary px-4 py-3 text-sm">
      <FlaskConicalIcon className="size-4 text-ai" aria-hidden />
      <p className="flex-1">
        Versão {version} em teste em {percent}% das conversas.
      </p>
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() =>
          end.mutate(undefined, {
            onSuccess: () => toast.success("Teste encerrado."),
            onError: (error) => toast.error("Não foi possível encerrar", { description: actionErrorMessage(error) }),
          })
        }
      >
        Encerrar teste
      </Button>
      <Button
        size="sm"
        disabled={busy}
        onClick={() =>
          promote.mutate(version, {
            onSuccess: () => toast.success(`Versão ${version} ativa em 100% das conversas.`),
            onError: (error) => toast.error("Não foi possível ativar", { description: actionErrorMessage(error) }),
          })
        }
      >
        Usar em 100%
      </Button>
    </div>
  );
}

function Editor({
  profile,
  version,
  settings,
  isAdmin,
}: {
  profile: AgentProfile;
  version: number;
  settings: AiSettings;
  isAdmin: boolean;
}) {
  const canary = useCanary().data;
  const save = useSaveProfile();
  const startCanary = useStartCanary();
  const updateSettings = useUpdateAiSettings();
  const busy = save.isPending || startCanary.isPending || updateSettings.isPending;

  const onSubmit = async (values: AgentFormValues, mode: "save" | "canary") => {
    const input = toProfileInput(profile, values);
    try {
      const triggersChanged = (Object.keys(values.handoffTriggers) as (keyof typeof values.handoffTriggers)[]).some(
        (key) => values.handoffTriggers[key] !== settings.handoffTriggers[key],
      );
      if (isAdmin && (values.handoffThreshold !== settings.handoffThreshold || triggersChanged)) {
        await updateSettings.mutateAsync({ handoffThreshold: values.handoffThreshold, handoffTriggers: values.handoffTriggers });
      }
      if (mode === "canary") {
        const created = await startCanary.mutateAsync(input);
        toast.success(`Versão ${created.version} em teste em 10% das conversas.`);
      } else {
        const created = await save.mutateAsync(input);
        toast.success(`Versão ${created.version} salva e ativa.`);
      }
    } catch (error) {
      toast.error("Não foi possível salvar", { description: actionErrorMessage(error) });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex-1">
          <h1 className="text-[28px] font-semibold">Agente de IA</h1>
          <p className="text-sm text-muted-foreground">
            Prompt versão {version} · em {canary ? 100 - canary.percent : 100}% das conversas
          </p>
        </div>
        <Button type="submit" form={AGENT_FORM_ID} value="canary" variant="outline" disabled={busy || Boolean(canary)}>
          Testar com 10% das conversas
        </Button>
        <Button type="submit" form={AGENT_FORM_ID} value="save" disabled={busy}>
          {busy ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
          Salvar alterações
        </Button>
      </div>

      <AiStatus settings={settings} isAdmin={isAdmin} />
      {canary ? <CanaryBanner version={canary.version} percent={canary.percent} /> : null}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <AgentForm
          key={version}
          defaultValues={toFormValues(profile, settings)}
          canEditThreshold={isAdmin}
          onSubmit={(values, mode) => void onSubmit(values, mode)}
        />
        <div className="space-y-5">
          <KnowledgeBase />
          <NumberProtection />
          <Playground />
        </div>
      </div>
    </div>
  );
}

function AgentScreen() {
  const user = useCurrentUser();
  const profile = useAgentProfile();
  const settings = useAiSettings();
  if (profile.isPending || settings.isPending) return <LoadingState rows={8} />;
  if (settings.isError) return <ErrorState description={describeApiError(settings.error)} onRetry={() => void settings.refetch()} />;
  if (profile.isError) {
    // No profile yet: the brain form creates the first one.
    return (
      <div className="space-y-6">
        <h1 className="text-[28px] font-semibold">Agente de IA</h1>
        <AiStatus settings={settings.data} isAdmin={user.role === "admin"} />
        <ErrorState
          title="Perfil do agente indisponível"
          description={`${describeApiError(profile.error)} Envie o formulário do cérebro para criar o perfil.`}
          onRetry={() => void profile.refetch()}
        />
        <KnowledgeBase />
      </div>
    );
  }
  return (
    <Editor
      profile={profile.data.profile}
      version={profile.data.version}
      settings={settings.data}
      isAdmin={user.role === "admin"}
    />
  );
}

export function AgentPage() {
  return (
    <PageGuard>
      <AgentScreen />
    </PageGuard>
  );
}
