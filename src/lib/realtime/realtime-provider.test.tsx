import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AuthProvider, useAuth } from "@/lib/auth/auth-provider";
import { peekLogoutReason } from "@/lib/auth/session-storage";
import { createTestQueryClient, signIn } from "@/test/utils";

import { RealtimeProvider, useRealtimeEvent, useRealtimeStatus } from "./realtime-provider";
import { FakeSocket } from "@/test/fake-socket";

import type { RealtimeSocket } from "./socket";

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
