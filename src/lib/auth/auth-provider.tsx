"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";

import { api, onUnauthorized, unwrap } from "@/lib/api";
import type { LoginRequest, SessionUser, TenantSession } from "@/lib/api/types";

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
  | { status: "authenticated"; user: SessionUser; token: string };

/** Institution users get a session; the super admin always goes through TOTP first. */
export type LoginOutcome =
  | { status: "signed-in"; user: SessionUser }
  | { status: "totp"; challengeToken: string; setup: { otpauthUrl: string; secret: string } | null };

export interface AuthContextValue {
  state: AuthState;
  login: (credentials: LoginRequest) => Promise<LoginOutcome>;
  verifyTotp: (challengeToken: string, code: string) => Promise<SessionUser>;
  /** Replaces the token (enter/leave an institution) and starts from a clean cache. */
  switchSession: (accessToken: string) => Promise<SessionUser>;
  logout: (reason?: LogoutReason) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** setTimeout overflows above ~24.8 days; the JWT lives 12 h, so this is only a guard. */
const MAX_TIMEOUT_MS = 2_147_483_647;

export const ME_QUERY_KEY = ["auth", "me"] as const;

function fetchSession(accessToken: string) {
  return unwrap(api.GET("/v1/auth/me", { headers: { Authorization: `Bearer ${accessToken}` } }));
}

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

  // Role, status and mustChangePassword are re-read by the API on every request; keep the
  // cached session in step (navigation, first-access redirect).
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

  const switchSession = useCallback(
    async (accessToken: string) => {
      const user = await fetchSession(accessToken);
      queryClient.clear();
      startSession({ token: accessToken, user });
      return user;
    },
    [queryClient],
  );

  const login = useCallback(
    async (credentials: LoginRequest): Promise<LoginOutcome> => {
      const result = await unwrap(api.POST("/v1/auth/login", { body: credentials }));
      if ("accessToken" in result) return { status: "signed-in", user: await switchSession(result.accessToken) };
      const setup = "totpSetupRequired" in result ? { otpauthUrl: result.otpauthUrl, secret: result.secret } : null;
      return { status: "totp", challengeToken: result.challengeToken, setup };
    },
    [switchSession],
  );

  const verifyTotp = useCallback(
    async (challengeToken: string, code: string) => {
      const result = await unwrap(api.POST("/v1/auth/totp", { body: { challengeToken, code } }));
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

  const value = useMemo(
    () => ({ state, login, verifyTotp, switchSession, logout }),
    [state, login, verifyTotp, switchSession, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}

/** True when the session acts inside an institution (has a tenant role). */
export function isTenantSession(user: SessionUser): user is TenantSession {
  return user.role !== null && user.tenantId !== null;
}

/** The signed-in user inside an institution. Only call under pages guarded by <PageGuard>. */
export function useCurrentUser(): TenantSession {
  const { state } = useAuth();
  if (state.status !== "authenticated" || !isTenantSession(state.user)) {
    throw new Error("useCurrentUser requires a session inside an institution");
  }
  return state.user;
}
