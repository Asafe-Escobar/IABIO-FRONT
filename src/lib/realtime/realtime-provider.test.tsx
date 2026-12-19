import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AuthProvider, useAuth } from "@/lib/auth/auth-provider";
import { peekLogoutReason } from "@/lib/auth/session-storage";
import { createTestQueryClient, signIn } from "@/test/utils";

import { RealtimeProvider, useRealtimeEvent, useRealtimeStatus } from "./realtime-provider";
import type { RealtimeSocket } from "./socket";

type Handler = (...args: unknown[]) => void;

/** Minimal stand-in for a socket.io client socket. */
class FakeSocket {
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

function setup() {
  const socket = new FakeSocket();
  const createSocket = vi.fn(() => socket as unknown as RealtimeSocket);
  const onMessage = vi.fn();
  const queryClient = createTestQueryClient();
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");

  function Probe() {
    const status = useRealtimeStatus();
    const { state } = useAuth();
    useRealtimeEvent("message.created", onMessage);
    return (
      <p>
        {status}/{state.status}
      </p>
    );
  }

  render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RealtimeProvider url="http://api.test" disabled={false} createSocket={createSocket}>
          <Probe />
        </RealtimeProvider>
      </AuthProvider>
    </QueryClientProvider>,
  );
  return { socket, createSocket, onMessage, invalidate };
}

describe("RealtimeProvider", () => {
  it("does not connect without a session", () => {
    const { createSocket } = setup();
    expect(createSocket).not.toHaveBeenCalled();
    expect(screen.getByText("disabled/unauthenticated")).toBeInTheDocument();
  });

  it("connects with the JWT in the handshake and delivers events", async () => {
    const { token } = signIn("agent");
    const { socket, createSocket, onMessage } = setup();

    expect(createSocket).toHaveBeenCalledWith("http://api.test", token);
    expect(socket.connect).toHaveBeenCalled();
    expect(screen.getByText("connecting/authenticated")).toBeInTheDocument();

    act(() => socket.emit("connect"));
    expect(screen.getByText("connected/authenticated")).toBeInTheDocument();

    const message = { id: "m1" };
    act(() => socket.emit("message.created", message));
    expect(onMessage).toHaveBeenCalledWith(message);
  });

  it("refetches REST data after a reconnect (no replay)", async () => {
    signIn("agent");
    const { socket, invalidate } = setup();
    act(() => socket.emit("connect"));
    expect(invalidate).not.toHaveBeenCalled();
    act(() => socket.emit("disconnect", "transport close"));
    act(() => socket.emit("connect"));
    expect(invalidate).toHaveBeenCalledWith();
  });

  it("returns to login on session.expired", async () => {
    signIn("agent");
    const { socket } = setup();
    act(() => socket.emit("session.expired", {}));
    await waitFor(() => expect(screen.getByText("disabled/unauthenticated")).toBeInTheDocument());
    expect(socket.disconnect).toHaveBeenCalled();
    expect(peekLogoutReason()).toBe("expired");
  });

  it("returns to login when the handshake is rejected", async () => {
    signIn("agent");
    const { socket } = setup();
    act(() => socket.emit("connect_error", new Error("UNAUTHORIZED")));
    await waitFor(() => expect(screen.getByText("disabled/unauthenticated")).toBeInTheDocument());
  });

  it("keeps the session on other connection errors", () => {
    signIn("agent");
    const { socket } = setup();
    act(() => socket.emit("connect_error", new Error("UNAVAILABLE")));
    expect(screen.getByText("disconnected/authenticated")).toBeInTheDocument();
  });
});
