import { env } from "@/lib/env";
import { readSession } from "@/lib/auth/session-storage";
import { getMockReady } from "@/mocks/ready";

import { createApiClient, handleRawUnauthorized } from "./client";

type Listener = () => void;
const unauthorizedListeners = new Set<Listener>();
const getToken = () => readSession()?.token ?? null;

/** Subscribe to "an authenticated request got 401". Returns the unsubscribe function. */
export function onUnauthorized(listener: Listener): () => void {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

/**
 * Raw-fetch counterpart of the API client middleware: reports a 401 (sent with this Authorization
 * header) so the session is ended, with the same stale-token guard as the typed client.
 */
export function reportUnauthorized(sentAuthorization: string | null): void {
  handleRawUnauthorized(sentAuthorization, getToken, () => unauthorizedListeners.forEach((listener) => listener()));
}

/** Shared, typed API client. The token is read from the stored session on every request. */
export const api = createApiClient({
  baseUrl: env.apiUrl,
  getToken,
  onUnauthorized: () => unauthorizedListeners.forEach((listener) => listener()),
  // In mock mode, hold requests until the MSW worker (src/instrumentation-client.ts) is active.
  beforeFetch: env.apiMocking ? getMockReady : undefined,
});

export { ApiError, describeApiError, unwrap } from "./client";
