import type { SessionUser } from "@/lib/api/types";

import { isTokenExpired } from "./jwt";

export interface StoredSession {
  token: string;
  user: SessionUser;
}

const SESSION_KEY = "iabio.session";
const LOGOUT_REASON_KEY = "iabio.logoutReason";

export type LogoutReason = "expired" | "manual";

function storage(kind: "local" | "session"): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * Returns the stored session if present and not expired. Never clears storage: ending a session
 * goes through the session store, so React is notified (see session-store.ts).
 */
export function readSession(now: number = Date.now()): StoredSession | null {
  const raw = storage("local")?.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (typeof parsed.token !== "string" || !parsed.user?.kind || isTokenExpired(parsed.token, now)) return null;
    return { token: parsed.token, user: parsed.user };
  } catch {
    return null;
  }
}

export function writeSession(session: StoredSession): void {
  storage("local")?.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  storage("local")?.removeItem(SESSION_KEY);
}

/** Remembers why the user was signed out, so the login page can explain it once. */
export function setLogoutReason(reason: LogoutReason): void {
  storage("session")?.setItem(LOGOUT_REASON_KEY, reason);
}

export function peekLogoutReason(): LogoutReason | null {
  const value = storage("session")?.getItem(LOGOUT_REASON_KEY);
  return value === "expired" || value === "manual" ? value : null;
}

export function clearLogoutReason(): void {
  storage("session")?.removeItem(LOGOUT_REASON_KEY);
}

export const SESSION_STORAGE_KEY = SESSION_KEY;
