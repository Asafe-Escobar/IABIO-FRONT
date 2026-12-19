import { z } from "zod";

import type { AgentProfile, AgentProfileInput, AiSettings } from "./hooks";

export const TONES = [
  { value: "consultivo", label: "Consultivo" },
  { value: "direto", label: "Direto" },
  { value: "descontraído", label: "Descontraído" },
] as const;

const criterionSchema = z.object({
  field: z.string(),
  label: z.string().trim().min(1, "Descreva o critério.").max(120),
  description: z.string().trim().max(300),
  weight: z.number({ error: "Informe o peso." }).int("Use um número inteiro.").min(0, "Mínimo 0.").max(100, "Máximo 100."),
});

/** Editable part of the agent profile on the "Agente de IA" screen (docs/design). */
export const agentFormSchema = z
  .object({
    personaName: z.string().trim().min(1, "Informe o nome do assistente.").max(80),
    tone: z.string().min(1),
    conversationGoal: z.string().trim().max(4000),
    criteria: z.array(criterionSchema).max(20),
    handoffThreshold: z.number().int().min(0).max(100),
    handoffTriggers: z.object({
      lead_requested_human: z.boolean(),
      out_of_policy_negotiation: z.boolean(),
      complaint_or_sensitive: z.boolean(),
      knowledge_gap: z.boolean(),
    }),
  })
  .refine((values) => values.criteria.reduce((sum, item) => sum + item.weight, 0) <= 100, {
    path: ["criteria"],
    message: "A soma dos pesos não pode passar de 100.",
  });

export type AgentFormValues = z.infer<typeof agentFormSchema>;

export function toFormValues(
  profile: AgentProfile,
  { handoffThreshold, handoffTriggers }: Pick<AiSettings, "handoffThreshold" | "handoffTriggers">,
): AgentFormValues {
  return {
    personaName: profile.persona.name,
    tone: profile.persona.tone || "consultivo",
    conversationGoal: profile.conversationGoal,
    criteria: profile.qualificationCriteria.map((item) => ({
      field: item.field,
      label: item.label,
      description: item.description ?? "",
      weight: item.weight,
    })),
    handoffThreshold,
    handoffTriggers,
  };
}

/** Field key for a new criterion: slug of the label, unique in the list. */
export function criterionKey(label: string, taken: string[]): string {
  const base =
    label
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 40) || "criterio";
  let key = base;
  for (let n = 2; taken.includes(key); n += 1) key = `${base}_${n}`;
  return key;
}

/** Applies the edited values on top of the current profile (other fields are kept). */
export function toProfileInput(profile: AgentProfile, values: AgentFormValues): AgentProfileInput {
  const taken = values.criteria.map((item) => item.field).filter(Boolean);
  const qualificationCriteria = values.criteria.map((item) => {
    const field = item.field || criterionKey(item.label, taken);
    if (!item.field) taken.push(field);
    const previous = profile.qualificationCriteria.find((criterion) => criterion.field === field);
    return {
      ...previous,
      field,
      label: item.label,
      weight: item.weight,
      description: item.description || undefined,
    };
  });
  return {
    ...profile,
    persona: { ...profile.persona, name: values.personaName, tone: values.tone },
    conversationGoal: values.conversationGoal,
    qualificationCriteria,
  };
}
