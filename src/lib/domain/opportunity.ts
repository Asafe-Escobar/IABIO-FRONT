import type { Opportunity, User } from "@/lib/api/types";

export type Stage = Opportunity["stage"];

export const STAGE_LABELS: Record<Stage, string> = {
  NEW: "Novo",
  AI_ENGAGED: "Em atendimento IA",
  QUALIFIED: "Qualificado",
  WITH_HUMAN: "Com atendente",
  PROPOSAL_OR_SCHEDULED: "Proposta / agendado",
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

export const STAGE_ORDER: readonly Stage[] = [
  "NEW",
  "AI_ENGAGED",
  "QUALIFIED",
  "WITH_HUMAN",
  "PROPOSAL_OR_SCHEDULED",
  "WON",
  "LOST",
  "DISQUALIFIED",
  "NURTURE",
];

/** Column dot colors from docs/design. */
export const STAGE_DOT: Record<Stage, string> = {
  NEW: "bg-gray-400",
  AI_ENGAGED: "bg-ai",
  QUALIFIED: "bg-amber-600",
  WITH_HUMAN: "bg-emerald-500",
  PROPOSAL_OR_SCHEDULED: "bg-sky-500",
  WON: "bg-gray-900",
  LOST: "bg-red-500",
  DISQUALIFIED: "bg-gray-500",
  NURTURE: "bg-violet-400",
};

export const REASON_REQUIRED: readonly Stage[] = ["LOST", "DISQUALIFIED"];

/**
 * Score threshold for handing a lead to a human. TODO(api): tenants.handoff_threshold is not
 * exposed yet; 70 matches docs/design.
 */
export const HANDOFF_THRESHOLD = 70;

/** Score chip colors from docs/design: green >= threshold, amber >= 40, gray below. */
export function scoreTone(score: number): string {
  if (score >= HANDOFF_THRESHOLD) return "bg-success-soft text-success";
  if (score >= 40) return "bg-warning-soft text-warning";
  return "bg-muted text-muted-foreground";
}

type Source = "meta_ctwa" | "meta_leadform" | "google_leadform" | "google_whatsapp_link" | "organic" | "unknown";

export const SOURCE_LABELS: Record<Source, string> = {
  meta_ctwa: "Meta Ads",
  meta_leadform: "Meta Ads",
  google_leadform: "Google Ads",
  google_whatsapp_link: "Google Ads",
  organic: "Orgânico",
  unknown: "Desconhecida",
};

export const SOURCE_DETAIL: Record<Source, string> = {
  meta_ctwa: "clique para WhatsApp",
  meta_leadform: "formulário",
  google_leadform: "formulário",
  google_whatsapp_link: "link para WhatsApp",
  organic: "contato direto",
  unknown: "",
};
