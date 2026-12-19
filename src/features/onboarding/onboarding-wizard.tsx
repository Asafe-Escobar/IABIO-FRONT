"use client";

import { ArrowLeftIcon, CheckCircle2Icon, CircleIcon, Loader2Icon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { PageGuard } from "@/components/layout/page-guard";
import { ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { ApiError, describeApiError } from "@/lib/api";
import { formatFullDateTime } from "@/features/inbox/format";
import { cn } from "@/lib/utils";

import { FieldInput } from "./field-input";
import {
  useFormDefinition,
  useOnboardingState,
  useSaveDraft,
  useSubmissions,
  useSubmitOnboarding,
  type Answers,
  type FormField,
  type FormSection,
  type Segment,
} from "./hooks";

const AUTOSAVE_MS = 1500;

function isEmpty(value: unknown): boolean {
  return value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);
}

/** Required fields still empty in a section (same rule as the API, for the step marks). */
function missingIn(section: FormSection, answers: Answers): string[] {
  return section.fields
    .filter((field) => {
      if (!field.required) return false;
      const value = answers[section.key]?.[field.key];
      return isEmpty(value) || (field.minItems !== undefined && Array.isArray(value) && value.length < field.minItems);
    })
    .map((field) => field.label);
}

/** Message under a missing field: lists with minItems say how many are still needed. */
export function missingMessage(field: FormField, value: unknown): string {
  const count = Array.isArray(value) ? value.length : 0;
  if (field.minItems !== undefined && count > 0 && count < field.minItems) {
    return `Adicione pelo menos ${field.minItems} (faltam ${field.minItems - count}).`;
  }
  return "Resposta obrigatória.";
}

/** Paths reported by the API on submit (`answers.section.field`). */
function serverMissing(error: unknown): string[] {
  if (!(error instanceof ApiError) || !Array.isArray(error.details)) return [];
  return (error.details as { path?: string }[]).map((item) => item.path?.replace(/^answers\./, "") ?? "").filter(Boolean);
}

function History() {
  const submissions = useSubmissions();
  const sent = submissions.data?.items.filter((item) => item.status === "submitted") ?? [];
  if (!sent.length) return null;
  return (
    <section className="rounded-2xl border bg-card p-5">
      <h2 className="font-sans text-[15px] font-semibold">Versões enviadas</h2>
      <ul className="mt-2 divide-y text-sm">
        {sent.map((item) => (
          <li key={item.id} className="flex flex-wrap justify-between gap-2 py-2">
            <span>Versão {item.version}</span>
            <span className="text-muted-foreground">
              {item.submittedAt ? formatFullDateTime(item.submittedAt) : "—"} ·{" "}
              {item.processingError
                ? `erro ao processar: ${item.processingError}`
                : item.processedAt
                  ? `perfil v${item.agentProfileVersion ?? "?"} gerado`
                  : "processando"}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Wizard({ initial, initialSegment }: { initial: Answers; initialSegment: Segment }) {
  const [answers, setAnswers] = useState<Answers>(initial);
  const [step, setStep] = useState(0);
  // Last answers the server has; anything else is unsaved (a save in flight may be outdated).
  const [saved, setSaved] = useState<Answers>(initial);
  const dirty = answers !== saved;
  const [missing, setMissing] = useState<string[]>([]);
  const segment = (answers.company?.segment as Segment | undefined) ?? initialSegment;
  const form = useFormDefinition(segment);
  const saveDraft = useSaveDraft();
  const submit = useSubmitOnboarding();
  const { mutate: saveDraftNow } = saveDraft;

  // Autosave: the draft is saved a moment after the last change.
  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(() => {
      saveDraftNow(answers, {
        onSuccess: () => setSaved(answers),
        onError: (error) => toast.error("Rascunho não salvo", { description: describeApiError(error) }),
      });
    }, AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [answers, dirty, saveDraftNow]);

  if (form.isPending) return <LoadingState rows={6} />;
  if (form.isError) return <ErrorState description={describeApiError(form.error)} onRetry={() => void form.refetch()} />;

  const sections = form.data.sections;
  const current = sections[Math.min(step, sections.length - 1)]!;
  const total = sections.filter((section) => section.required).length;
  const done = sections.filter((section) => section.required && missingIn(section, answers).length === 0).length;
  const last = step >= sections.length - 1;

  const setField = (section: string, field: string, value: unknown) => {
    setAnswers((previous) => ({ ...previous, [section]: { ...previous[section], [field]: value } }));
  };

  const onSubmit = () =>
    submit.mutate(answers, {
      onSuccess: (result) => {
        setSaved(answers);
        setMissing([]);
        toast.success(`Formulário enviado (versão ${result.version}). O perfil do agente será atualizado.`);
      },
      onError: (error) => {
        const paths = serverMissing(error);
        setMissing(paths);
        const first = sections.findIndex((section) => paths.some((path) => path.startsWith(`${section.key}.`)));
        if (first >= 0) setStep(first);
        toast.error("Não foi possível enviar", { description: describeApiError(error) });
      },
    });

  const fieldMissing = (key: string) => missing.includes(`${current.key}.${key}`);

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
      <nav aria-label="Etapas do formulário" className="rounded-2xl border bg-card p-3">
        <div className="px-2 pb-3">
          <p className="text-xs text-muted-foreground">
            {done} de {total} etapas obrigatórias
          </p>
          <div
            className="mt-1.5 h-1.5 rounded-full bg-muted"
            role="progressbar"
            aria-label="Progresso do formulário"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done}
          >
            <div className="h-full rounded-full bg-primary" style={{ width: `${total ? (done / total) * 100 : 100}%` }} />
          </div>
        </div>
        <ol className="space-y-0.5">
          {sections.map((section, index) => {
            const complete = missingIn(section, answers).length === 0;
            return (
              <li key={section.key}>
                <button
                  type="button"
                  aria-current={index === step ? "step" : undefined}
                  onClick={() => setStep(index)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    index === step ? "bg-accent font-medium text-accent-foreground" : "hover:bg-muted",
                  )}
                >
                  {complete ? (
                    <CheckCircle2Icon className="size-4 shrink-0 text-success" aria-label="completa" />
                  ) : (
                    <CircleIcon className="size-4 shrink-0 text-muted-foreground" aria-label="pendente" />
                  )}
                  <span className="flex-1">{section.title}</span>
                  {section.required ? null : <span className="text-xs text-muted-foreground">opcional</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (last) onSubmit();
          else setStep(step + 1);
        }}
        className="space-y-5 rounded-2xl border bg-card p-5"
      >
        <div>
          <h2 className="font-sans text-lg font-semibold">{current.title}</h2>
          {current.description ? <p className="text-sm text-muted-foreground">{current.description}</p> : null}
        </div>
        {current.fields.map((field) => (
          <div key={field.key} className={cn(fieldMissing(field.key) && "rounded-lg ring-2 ring-destructive/60 ring-offset-4")}>
            <FieldInput field={field} value={answers[current.key]?.[field.key]} onChange={(value) => setField(current.key, field.key, value)} />
            {fieldMissing(field.key) ? <p className="mt-1 text-sm text-destructive">{missingMessage(field, answers[current.key]?.[field.key])}</p> : null}
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-2 border-t pt-4">
          <Button type="button" variant="outline" disabled={step === 0} onClick={() => setStep(step - 1)}>
            Voltar
          </Button>
          <p className="flex-1 text-xs text-muted-foreground" aria-live="polite">
            {saveDraft.isPending ? "Salvando rascunho…" : dirty ? "Alterações não salvas" : "Rascunho salvo"}
          </p>
          <Button type="submit" disabled={submit.isPending}>
            {submit.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
            {last ? "Enviar formulário" : "Próxima etapa"}
          </Button>
        </div>
      </form>
    </div>
  );
}

function OnboardingScreen() {
  const state = useOnboardingState();
  return (
    <div className="space-y-6">
      <Link href="/agent" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" aria-hidden />
        Agente de IA
      </Link>
      <div>
        <h1 className="text-[28px] font-semibold">Formulário do cérebro</h1>
        <p className="text-sm text-muted-foreground">
          O que a IA precisa saber sobre o seu negócio. As respostas são salvas como rascunho; cada envio gera uma nova
          versão do perfil.
        </p>
      </div>
      {state.isPending ? (
        <LoadingState rows={6} />
      ) : state.isError ? (
        <ErrorState description={describeApiError(state.error)} onRetry={() => void state.refetch()} />
      ) : (
        <>
          {!state.data.submitted ? (
            <p className="rounded-2xl border border-warning/20 bg-warning-soft px-4 py-3 text-sm">
              A IA só pode ser ligada depois que as etapas obrigatórias forem enviadas.
            </p>
          ) : null}
          <Wizard
            initial={(state.data.draft ?? state.data.latest)?.answers ?? {}}
            initialSegment={state.data.segment}
          />
          <History />
        </>
      )}
    </div>
  );
}

export function OnboardingPage() {
  return (
    <PageGuard>
      <OnboardingScreen />
    </PageGuard>
  );
}
