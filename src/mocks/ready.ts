/**
 * Hand-off between src/instrumentation-client.ts (browser-only entry, starts the MSW worker)
 * and the API client (holds requests until the worker is active). A window property avoids
 * relying on both entries sharing one module instance.
 */
declare global {
  interface Window {
    __iabioMockReady?: Promise<void>;
  }
}

export function setMockReady(promise: Promise<void>): void {
  window.__iabioMockReady = promise;
}

export function getMockReady(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  return window.__iabioMockReady ?? Promise.resolve();
}
