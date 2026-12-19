import type { Opportunity, User } from "@/lib/api/types";

export type Stage = Opportunity["stage"];

export const STAGE_LABELS: Record<Stage, string> = {
  NEW: "Novo",
  AI_ENGAGED: "Em atendimento pela IA",
  QUALIFIED: "Qualificado",
  WITH_HUMAN: "Com atendente",
  PROPOSAL_OR_SCHEDULED: "Proposta ou agendado",
  WON: "Ganho",
  LOST: "Perdido",
  DISQUALIFIED: "Desqualificado",
  NURTURE: "Nutrição",
};

export const TERMINAL_STAGES: readonly Stage[] = ["WON", "LOST", "DISQUALIFIED"];

/** Same rule as the API: the newest opportunity of the contact that is not WON/LOST/DISQUALIFIED. */
export function pickOpenOpportunity(items: readonly Opportunity[]): Opportunity | undefined {
  return items
    .filter((item) => !TERMINAL_STAGES.includes(item.stage))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
}

/**
 * Same rule as the API: agents may not take over or answer a lead owned by another attendant;
 * managers and admins may override.
 */
export function isOwnedByAnotherAttendant(opportunity: Opportunity | undefined, user: Pick<User, "id" | "role">): boolean {
  if (!opportunity || user.role !== "agent") return false;
  return opportunity.ownerType === "human" && opportunity.ownerUserId !== null && opportunity.ownerUserId !== user.id;
}
