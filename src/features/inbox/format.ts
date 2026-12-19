import type { Contact } from "@/lib/api/types";

/** "+5511987654321" -> "+55 11 98765-4321". Other countries are returned as received. */
export function formatPhone(phoneE164: string): string {
  const match = /^\+55(\d{2})(\d{4,5})(\d{4})$/.exec(phoneE164);
  if (!match) return phoneE164;
  const [, area, prefix, suffix] = match;
  return `+55 ${area} ${prefix}-${suffix}`;
}

export function contactDisplayName(contact: Pick<Contact, "name" | "phoneE164"> | null | undefined): string {
  if (!contact) return "Contato";
  return contact.name?.trim() || formatPhone(contact.phoneE164);
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

const DAY_MS = 24 * 60 * 60 * 1000;

function dayDiff(date: Date, now: Date): number {
  return Math.round((startOfDay(now) - startOfDay(date)) / DAY_MS);
}

const timeFormat = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });
const shortDateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });
const weekdayFormat = new Intl.DateTimeFormat("pt-BR", { weekday: "long" });
const longDateFormat = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric" });
const fullFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

/** Conversation list: "14:32" today, "Ontem", weekday within a week, else "18/12/26". */
export function formatListTime(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const diff = dayDiff(date, now);
  if (diff <= 0) return timeFormat.format(date);
  if (diff === 1) return "Ontem";
  if (diff < 7) return weekdayFormat.format(date);
  return shortDateFormat.format(date);
}

/** Day separator in the thread: "Hoje", "Ontem" or "18 de dezembro de 2026". */
export function formatDayLabel(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const diff = dayDiff(date, now);
  if (diff <= 0) return "Hoje";
  if (diff === 1) return "Ontem";
  return longDateFormat.format(date);
}

export function formatMessageTime(iso: string): string {
  return timeFormat.format(new Date(iso));
}

export function formatFullDateTime(iso: string): string {
  return fullFormat.format(new Date(iso));
}

export function isSameDay(a: string, b: string): boolean {
  return startOfDay(new Date(a)) === startOfDay(new Date(b));
}
