"use client";

import { useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useRef, useState } from "react";

import { ME_QUERY_KEY, useAuth } from "@/lib/auth/auth-provider";
import { env } from "@/lib/env";

import type { RealtimeEventName, RealtimeStatus, ServerToClientEvents } from "./events";
import { UNAUTHORIZED_HANDSHAKE, createRealtimeSocket, type RealtimeSocket } from "./socket";

interface RealtimeContextValue {
  socket: RealtimeSocket | null;
  status: RealtimeStatus;
}

const RealtimeContext = createContext<RealtimeContextValue>({ socket: null, status: "disabled" });

interface RealtimeProviderProps {
  children: React.ReactNode;
  /** Defaults to NEXT_PUBLIC_SOCKET_URL. */
  url?: string;
  /** Turn the socket off (e.g. when the API is mocked by MSW). */
  disabled?: boolean;
  /** Injection point for tests. */
  createSocket?: typeof createRealtimeSocket;
}

export function RealtimeProvider({
  children,
  url = env.socketUrl,
  disabled = env.apiMocking,
  createSocket = createRealtimeSocket,
}: RealtimeProviderProps) {
  const { state, logout } = useAuth();
  const queryClient = useQueryClient();
  const token = state.status === "authenticated" ? state.token : null;
  const [connection, setConnection] = useState<RealtimeContextValue>({ socket: null, status: "disabled" });
  const hasConnectedRef = useRef(false);

  useEffect(() => {
    if (!token || disabled) return;
    const socket = createSocket(url, token);
    hasConnectedRef.current = false;
    let reconnectTimer: number | undefined;

    const update = (status: RealtimeStatus) => setConnection({ socket, status });

    socket.on("connect", () => {
      // Events are not replayed: after a reconnect, refetch everything from REST.
      if (hasConnectedRef.current) void queryClient.invalidateQueries();
      hasConnectedRef.current = true;
      update("connected");
    });
    socket.on("disconnect", (reason) => {
      update("disconnected");
      // The API drops the socket when the user is deactivated or changes role. socket.io does
      // not retry a server-side disconnect: re-check the session (a 401 signs out), then retry.
      if (reason === "io server disconnect") {
        void queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });
        reconnectTimer = window.setTimeout(() => socket.connect(), 2_000);
      }
    });
    socket.on("connect_error", (error) => {
      if (error.message === UNAUTHORIZED_HANDSHAKE) {
        socket.disconnect();
        logout("expired");
        return;
      }
      update("disconnected");
    });
    socket.on("session.expired", () => {
      socket.disconnect();
      logout("expired");
    });

    update("connecting");
    socket.connect();

    return () => {
      window.clearTimeout(reconnectTimer);
      socket.removeAllListeners();
      socket.disconnect();
      setConnection({ socket: null, status: "disabled" });
    };
  }, [token, disabled, url, createSocket, logout, queryClient]);

  return <RealtimeContext.Provider value={connection}>{children}</RealtimeContext.Provider>;
}

export function useRealtimeStatus(): RealtimeStatus {
  return useContext(RealtimeContext).status;
}

/** Subscribes to a realtime event while the component is mounted. */
export function useRealtimeEvent<E extends RealtimeEventName>(event: E, handler: ServerToClientEvents[E]): void {
  const { socket } = useContext(RealtimeContext);
  const handlerRef = useRef(handler);

  useEffect(() => {
    handlerRef.current = handler;
  });

  useEffect(() => {
    if (!socket) return;
    const listener = ((payload: Parameters<ServerToClientEvents[E]>[0]) =>
      (handlerRef.current as (value: typeof payload) => void)(payload)) as ServerToClientEvents[E];
    // socket.io-client's typed `on` cannot narrow a generic event name.
    (socket.on as (event: E, listener: ServerToClientEvents[E]) => void)(event, listener);
    return () => {
      (socket.off as (event: E, listener: ServerToClientEvents[E]) => void)(event, listener);
    };
  }, [socket, event]);
}
