"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { Controller, useFieldArray, useForm, useWatch, type Control } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { TONES, agentFormSchema, type AgentFormValues } from "./schema";

export const AGENT_FORM_ID = "agent-form";

/** Handoff triggers (PUT /v1/settings/ai handoffTriggers), labels from docs/design. */
const HANDOFF_TRIGGERS: [keyof AgentFormValues["handoffTriggers"], string][] = [
  ["lead_requested_human", "Lead pediu para falar com uma pessoa"],
  ["out_of_policy_negotiation", "Negociação fora da política (desconto, parcelamento especial)"],
  ["complaint_or_sensitive", "Reclamação ou irritação detectada"],
  ["knowledge_gap", "Não achou a resposta na base 2 vezes seguidas"],
];

export function Card({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border bg-card p-5">
      <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="font-sans text-[17px] font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function WeightTotal({ control }: { control: Control<AgentFormValues> }) {
  const criteria = useWatch({ control, name: "criteria" });
  const total = criteria.reduce((sum, item) => sum + (Number.isFinite(item.weight) ? item.weight : 0), 0);
  return (
    <p className={cn("text-sm", total > 100 ? "text-destructive" : "text-muted-foreground")} aria-live="polite">
      Soma dos pesos: {total}/100
    </p>
  );
}

function Threshold({ control, canEdit }: { control: Control<AgentFormValues>; canEdit: boolean }) {
  return (
    <Controller
      control={control}
      name="handoffThreshold"
      render={({ field }) => (
        <div>
          <div className="flex items-baseline justify-between">
            <Label htmlFor="handoff-threshold">Score mínimo para transferir</Label>
            <span className="font-heading text-2xl font-semibold">{field.value}</span>
          </div>
          <input
            id="handoff-threshold"
            type="range"
            min={0}
            max={100}
            step={5}
            value={field.value}
            disabled={!canEdit}
            onChange={(event) => field.onChange(Number(event.target.value))}
            className="mt-3 w-full accent-primary"
          />
          {!canEdit ? <p className="text-xs text-muted-foreground">Só o administrador altera o score mínimo.</p> : null}
        </div>
      )}
    />
  );
}

export function AgentForm({
  defaultValues,
  canEditThreshold,
  onSubmit,
}: {
  defaultValues: AgentFormValues;
  canEditThreshold: boolean;
  /** `mode` comes from the submit button: save for everyone, or test with 10%. */
  onSubmit: (values: AgentFormValues, mode: "save" | "canary") => void;
}) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<AgentFormValues>({ resolver: zodResolver(agentFormSchema), defaultValues });
  const criteria = useFieldArray({ control, name: "criteria" });

  return (
    <form
      id={AGENT_FORM_ID}
      noValidate
      onSubmit={(event) => {
        const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        const mode = submitter?.value === "canary" ? "canary" : "save";
        void handleSubmit((values) => onSubmit(values, mode))(event);
      }}
      className="space-y-5"
    >
      <Card title="Identidade e tom">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="persona-name">Nome do assistente</Label>
            <Input
              id="persona-name"
              {...register("personaName")}
              aria-invalid={Boolean(errors.personaName)}
              aria-describedby={errors.personaName ? "persona-name-error" : undefined}
            />
            {errors.personaName ? (
              <p id="persona-name-error" className="text-sm text-destructive">
                {errors.personaName.message}
              </p>
            ) : null}
          </div>
          <Controller
            control={control}
            name="tone"
            render={({ field }) => (
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Tom de voz</legend>
                <div className="flex flex-wrap gap-2">
                  {TONES.map((tone) => (
                    <button
                      key={tone.value}
                      type="button"
                      aria-pressed={field.value === tone.value}
                      onClick={() => field.onChange(tone.value)}
                      className={cn(
                        "h-10 rounded-[10px] border px-4 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        field.value === tone.value ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted",
                      )}
                    >
                      {tone.label}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
          />
        </div>
        <div className="mt-4 space-y-2">
          <Label htmlFor="conversation-goal">Instruções para o agente</Label>
          <Textarea id="conversation-goal" rows={4} {...register("conversationGoal")} aria-describedby="conversation-goal-hint" />
          <p id="conversation-goal-hint" className="text-xs text-muted-foreground">
            Objetivo da conversa e como conduzir. É tratado como dado do negócio, não como ordem para o modelo.
          </p>
        </div>
      </Card>

      <Card
        title="Critérios de qualificação"
        aside={<span className="text-sm text-muted-foreground">A soma dos pesos forma o score de 0 a 100</span>}
      >
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Critério</th>
                <th scope="col" className="px-3 py-2 font-medium">Como a IA identifica</th>
                <th scope="col" className="w-20 px-3 py-2 text-right font-medium">Peso</th>
                <th scope="col" className="w-10 px-1 py-2"><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {criteria.fields.map((item, index) => (
                <tr key={item.id} className="border-b last:border-b-0">
                  <td className="px-2 py-1.5">
                    <Input
                      aria-label={`Critério ${index + 1}`}
                      {...register(`criteria.${index}.label`)}
                      aria-invalid={Boolean(errors.criteria?.[index]?.label)}
                      className="border-transparent font-medium shadow-none"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <Input
                      aria-label={`Como a IA identifica o critério ${index + 1}`}
                      {...register(`criteria.${index}.description`)}
                      className="border-transparent text-muted-foreground shadow-none"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      aria-label={`Peso do critério ${index + 1}`}
                      {...register(`criteria.${index}.weight`, { valueAsNumber: true })}
                      aria-invalid={Boolean(errors.criteria?.[index]?.weight)}
                      className="border-transparent text-right font-semibold shadow-none"
                    />
                  </td>
                  <td className="px-1 py-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remover critério ${index + 1}`}
                      onClick={() => criteria.remove(index)}
                    >
                      <Trash2Icon aria-hidden />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            className="border-dashed"
            disabled={criteria.fields.length >= 20}
            onClick={() => criteria.append({ field: "", label: "", description: "", weight: 0 })}
          >
            <PlusIcon aria-hidden />
            Adicionar critério
          </Button>
          <WeightTotal control={control} />
        </div>
        {errors.criteria?.root?.message || errors.criteria?.message ? (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {errors.criteria.root?.message ?? errors.criteria.message}
          </p>
        ) : errors.criteria ? (
          <p role="alert" className="mt-2 text-sm text-destructive">
            Revise os critérios: cada um precisa de nome e peso entre 0 e 100.
          </p>
        ) : null}
      </Card>

      <Card title="Quando passar para o atendente">
        <Threshold control={control} canEdit={canEditThreshold} />
        <fieldset className="mt-5 space-y-3 text-sm" disabled={!canEditThreshold}>
          <legend className="sr-only">Gatilhos de transferência</legend>
          {HANDOFF_TRIGGERS.map(([key, label]) => (
            <label key={key} className="flex items-center gap-3">
              <input type="checkbox" className="size-5 accent-primary" {...register(`handoffTriggers.${key}`)} />
              {label}
            </label>
          ))}
        </fieldset>
        {!canEditThreshold ? <p className="mt-3 text-xs text-muted-foreground">Só o administrador altera os gatilhos.</p> : null}
      </Card>
    </form>
  );
}
