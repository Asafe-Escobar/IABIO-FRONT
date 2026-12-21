/**
 * External store for the signed-in session (token + user), backed by localStorage so it
 * survives reloads and syncs across tabs. Read it in React with useSyncExternalStore.
 */
import { isTokenExpired } from "./jwt";
import {
  SESSION_STORAGE_KEY,
  clearSession,
  setLogoutReason,
  writeSession,
  type LogoutReason,
  type StoredSession,
} from "./session-storage";

type Listener = () => void;
const listeners = new Set<Listener>();

let cachedRaw: string | null | undefined;
let cachedSession: StoredSession | null = null;

function parse(raw: string | null): StoredSession | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<StoredSession>;
    // Sessions saved before the platform-admin contract (no `kind`) are dropped: sign in again.
    if (typeof value.token !== "string" || !value.user?.kind) return null;
    // Parsed once per stored value; an expiry that happens later is handled by AuthProvider's timer.
    if (isTokenExpired(value.token)) return null;
    return { token: value.token, user: value.user };
  } catch {
    return null;
  }
}

/** Current session, referentially stable while localStorage does not change. */
export function getSessionSnapshot(): StoredSession | null {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    raw = null;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedSession = parse(raw);
  }
  return cachedSession;
}

/** During server rendering the session is unknown. */
export function getServerSessionSnapshot(): undefined {
  return undefined;
}

function emit() {
  listeners.forEach((listener) => listener());
}

function onStorage(event: StorageEvent) {
  if (event.key === null || event.key === SESSION_STORAGE_KEY) emit();
}

export function subscribeSession(listener: Listener): () => void {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

export function startSession(session: StoredSession): void {
  writeSession(session);
  emit();
}

export function endSession(reason: LogoutReason): void {
  const hadSession = getSessionSnapshot() !== null;
  clearSession();
  if (hadSession) setLogoutReason(reason);
  emit();
}
