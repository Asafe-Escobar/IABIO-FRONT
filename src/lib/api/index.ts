import { env } from "@/lib/env";
import { readSession } from "@/lib/auth/session-storage";
import { getMockReady } from "@/mocks/ready";

import { createApiClient } from "./client";

type Listener = () => void;
const unauthorizedListeners = new Set<Listener>();

/** Subscribe to "an authenticated request got 401". Returns the unsubscribe function. */
export function onUnauthorized(listener: Listener): () => void {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

/** Shared, typed API client. The token is read from the stored session on every request. */
export const api = createApiClient({
  baseUrl: env.apiUrl,
  getToken: () => readSession()?.token ?? null,
  onUnauthorized: () => unauthorizedListeners.forEach((listener) => listener()),
  // In mock mode, hold requests until the MSW worker (src/instrumentation-client.ts) is active.
  beforeFetch: env.apiMocking ? getMockReady : undefined,
});

export { ApiError, describeApiError, unwrap } from "./client";
