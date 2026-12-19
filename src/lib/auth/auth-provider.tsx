"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";

import { api, onUnauthorized, unwrap } from "@/lib/api";
import type { LoginRequest, User } from "@/lib/api/types";

import { getTokenExpiry } from "./jwt";
import {
  endSession,
  getServerSessionSnapshot,
  getSessionSnapshot,
  startSession,
  subscribeSession,
} from "./session-store";
import type { LogoutReason } from "./session-storage";

export type AuthState =
  | { status: "loading"; user: null; token: null }
  | { status: "unauthenticated"; user: null; token: null }
  | { status: "authenticated"; user: User; token: string };

export interface AuthContextValue {
  state: AuthState;
  login: (credentials: LoginRequest) => Promise<User>;
  logout: (reason?: LogoutReason) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** setTimeout overflows above ~24.8 days; the JWT lives 12 h, so this is only a guard. */
const MAX_TIMEOUT_MS = 2_147_483_647;

export const ME_QUERY_KEY = ["auth", "me"] as const;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const session = useSyncExternalStore(subscribeSession, getSessionSnapshot, getServerSessionSnapshot);
  const token = session?.token ?? null;

  const logout = useCallback(
    (reason: LogoutReason = "manual") => {
      endSession(reason);
      queryClient.clear();
    },
    [queryClient],
  );

  // No refresh token: when the JWT expires, the session ends and the user signs in again.
  useEffect(() => {
    if (!token) return;
    const expiry = getTokenExpiry(token);
    const delay = expiry === null ? 0 : Math.min(Math.max(expiry - Date.now(), 0), MAX_TIMEOUT_MS);
    const timer = window.setTimeout(() => logout("expired"), delay);
    return () => window.clearTimeout(timer);
  }, [token, logout]);

  // Any authenticated request answered with 401 ends the session.
  useEffect(() => onUnauthorized(() => logout("expired")), [logout]);

  // Role and status are re-read by the API on every request; refresh the cached user so the
  // navigation reflects a role change. A 401 here is handled by the listener above.
  const me = useQuery({
    queryKey: [...ME_QUERY_KEY, token],
    queryFn: () => unwrap(api.GET("/v1/auth/me")),
    enabled: token !== null,
    staleTime: 60_000,
  });

  useEffect(() => {
    const current = getSessionSnapshot();
    if (!me.data || !current || current.token !== token) return;
    if (JSON.stringify(me.data) !== JSON.stringify(current.user)) {
      startSession({ token: current.token, user: me.data });
    }
  }, [me.data, token]);

  const login = useCallback(
    async (credentials: LoginRequest) => {
      const result = await unwrap(api.POST("/v1/auth/login", { body: credentials }));
      queryClient.clear();
      startSession({ token: result.accessToken, user: result.user });
      return result.user;
    },
    [queryClient],
  );

  const state = useMemo<AuthState>(() => {
    if (session === undefined) return { status: "loading", user: null, token: null };
    if (session === null) return { status: "unauthenticated", user: null, token: null };
    return { status: "authenticated", user: session.user, token: session.token };
  }, [session]);

  const value = useMemo(() => ({ state, login, logout }), [state, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}

/** The signed-in user. Only call under the authenticated layout. */
export function useCurrentUser(): User {
  const { state } = useAuth();
  if (state.status !== "authenticated") throw new Error("useCurrentUser requires an authenticated session");
  return state.user;
}
