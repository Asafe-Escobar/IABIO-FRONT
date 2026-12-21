import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { HttpResponse, http } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { api } from "@/lib/api";
import { sessionUser } from "@/mocks/fixtures";
import { server } from "@/mocks/node";
import { createTestQueryClient, getMockUser, signIn } from "@/test/utils";

import { AuthProvider, useAuth } from "./auth-provider";
import { getSessionSnapshot } from "./session-store";
import { peekLogoutReason } from "./session-storage";

function renderAuth() {
  const queryClient = createTestQueryClient();
  return renderHook(() => useAuth(), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={queryClient}>
        <AuthProvider>{children}</AuthProvider>
      </QueryClientProvider>
    ),
  });
}

afterEach(() => {
  vi.useRealTimers();
});

describe("AuthProvider", () => {
  it("starts signed out without a stored session", () => {
    const { result } = renderAuth();
    expect(result.current.state.status).toBe("unauthenticated");
  });

  it("restores a stored session", async () => {
    const { user } = signIn("manager");
    const { result } = renderAuth();
    expect(result.current.state).toMatchObject({ status: "authenticated", user: { id: user.id, role: "manager" } });
  });

  it("refreshes the cached user from /v1/auth/me (role changes apply)", async () => {
    signIn("agent");
    const promoted = { ...sessionUser(getMockUser("agent")), role: "manager" as const };
    server.use(http.get("http://api.test/v1/auth/me", () => HttpResponse.json(promoted)));
    const { result } = renderAuth();
    await waitFor(() => expect(result.current.state.user?.role).toBe("manager"));
  });

  it("signs out when an authenticated request gets 401", async () => {
    signIn("agent");
    const { result } = renderAuth();
    await waitFor(() => expect(result.current.state.status).toBe("authenticated"));

    server.use(
      http.get("http://api.test/v1/auth/me", () =>
        HttpResponse.json({ error: { code: "UNAUTHORIZED", message: "expired", requestId: "r" } }, { status: 401 }),
      ),
    );
    await act(async () => {
      await api.GET("/v1/auth/me");
    });

    await waitFor(() => expect(result.current.state.status).toBe("unauthenticated"));
    expect(getSessionSnapshot()).toBeNull();
    expect(peekLogoutReason()).toBe("expired");
  });

  it("signs out when the 12 h token expires (no refresh token)", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    signIn("agent", 60);
    const { result } = renderAuth();
    expect(result.current.state.status).toBe("authenticated");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(61_000);
    });

    expect(result.current.state.status).toBe("unauthenticated");
    expect(peekLogoutReason()).toBe("expired");
  });

  it("signs out immediately when the stored token is already expired", async () => {
    signIn("agent", -10);
    const { result } = renderAuth();
    await waitFor(() => expect(result.current.state.status).toBe("unauthenticated"));
  });

  it("manual logout clears the session without the expired notice", async () => {
    signIn("admin");
    const { result } = renderAuth();
    act(() => result.current.logout());
    expect(result.current.state.status).toBe("unauthenticated");
    expect(peekLogoutReason()).toBe("manual");
  });
});
