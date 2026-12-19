import { io, type Socket } from "socket.io-client";

import type { ClientToServerEvents, ServerToClientEvents } from "./events";

export type RealtimeSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** connect_error messages sent by the API when the handshake token is rejected. */
export const UNAUTHORIZED_HANDSHAKE = "UNAUTHORIZED";

export function createRealtimeSocket(url: string, token: string): RealtimeSocket {
  return io(url, {
    path: "/socket.io",
    auth: { token },
    autoConnect: false,
    reconnection: true,
    reconnectionDelay: 1_000,
    reconnectionDelayMax: 10_000,
  });
}
