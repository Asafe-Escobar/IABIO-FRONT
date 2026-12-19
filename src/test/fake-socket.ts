import { vi } from "vitest";

type Handler = (...args: unknown[]) => void;

/** Minimal stand-in for a socket.io client socket. */
export class FakeSocket {
  handlers = new Map<string, Set<Handler>>();
  connect = vi.fn();
  disconnect = vi.fn();
  on(event: string, handler: Handler) {
    if (!this.handlers.has(event)) this.handlers.set(event, new Set());
    this.handlers.get(event)!.add(handler);
    return this;
  }
  off(event: string, handler: Handler) {
    this.handlers.get(event)?.delete(handler);
    return this;
  }
  removeAllListeners() {
    this.handlers.clear();
    return this;
  }
  emit(event: string, ...args: unknown[]) {
    this.handlers.get(event)?.forEach((handler) => handler(...args));
  }
}

