import type { ReportOverview } from "@/lib/api/types";

export type { ReportOverview };

export interface Period {
  /** ISO 8601 instant (inclusive start). */
  from: string;
  /** ISO 8601 instant (exclusive end). */
  to: string;
}

export const REPORT_PRESETS = [7, 30, 90] as const;

export const OUTBOUND_STATUS_LABELS = [
  { key: "queued", label: "Na fila" },
  { key: "sent", label: "Enviadas" },
  { key: "delivered", label: "Entregues" },
  { key: "read", label: "Lidas" },
  { key: "failed", label: "Falhas" },
  { key: "blocked", label: "Bloqueadas" },
] as const;

export function formatNumber(value: number): string {
  return value.toLocaleString("pt-BR");
}

export function formatUsd(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "USD" });
}

/** `yyyy-mm-dd` (local) → `dd/mm/yyyy`. */
export function formatDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  if (!y || !m || !d) return day;
  return new Date(y, m - 1, d).toLocaleDateString("pt-BR");
}

function dayString(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Date inputs for the last `days` days, today included (local time). */
export function presetDays(days: number, now: Date = new Date()): { fromDay: string; toDay: string } {
  const to = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const from = new Date(to);
  from.setDate(from.getDate() - (days - 1));
  return { fromDay: dayString(from), toDay: dayString(to) };
}

/** Whole local days `fromDay`..`toDay` (both included) as the API's [from, to) instants. */
export function periodRange(fromDay: string, toDay: string): Period {
  const from = new Date(`${fromDay}T00:00:00`);
  const to = new Date(`${toDay}T00:00:00`);
  to.setDate(to.getDate() + 1);
  return { from: from.toISOString(), to: to.toISOString() };
}

/** Local `yyyy-mm-dd` of an ISO instant, to prefill the date inputs. */
export function dayOf(iso: string): string {
  return dayString(new Date(iso));
}
