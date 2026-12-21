import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, type RenderOptions } from "@testing-library/react";

import { TooltipProvider } from "@/components/ui/tooltip";
import type { User } from "@/lib/api/types";
import { AuthProvider } from "@/lib/auth/auth-provider";
import { startSession } from "@/lib/auth/session-store";
import { createMockToken, mockUsers, sessionUser } from "@/mocks/fixtures";

export function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
}

export function renderWithProviders(
  ui: React.ReactElement,
  { queryClient = createTestQueryClient(), ...options }: RenderOptions & { queryClient?: QueryClient } = {},
) {
  function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <TooltipProvider>{children}</TooltipProvider>
        </AuthProvider>
      </QueryClientProvider>
    );
  }
  return { queryClient, ...render(ui, { wrapper: Wrapper, ...options }) };
}

export function getMockUser(role: User["role"]): User {
  const user = mockUsers.find((candidate) => candidate.role === role);
  if (!user) throw new Error(`No mock user with role ${role}`);
  return user;
}

/** Stores a signed-in session, as if the user had logged in earlier. */
export function signIn(role: User["role"] = "agent", expiresInSeconds = 12 * 60 * 60) {
  const user = getMockUser(role);
  const token = createMockToken(user, expiresInSeconds);
  startSession({ token, user: sessionUser(user) });
  return { user, token };
}
