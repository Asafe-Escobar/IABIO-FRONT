import { HttpResponse, http } from "msw";

import { decodeAccessToken, isTokenExpired } from "@/lib/auth/jwt";
import type { ErrorResponse, LoginResponse, User } from "@/lib/api/types";
import type { paths } from "@/lib/api/schema";
import { env } from "@/lib/env";

import { MOCK_PASSWORD, createMockToken, mockUsers } from "./fixtures";

type HealthResponse = paths["/health"]["get"]["responses"][200]["content"]["application/json"];
type PresenceBody = paths["/v1/auth/me/presence"]["put"]["requestBody"]["content"]["application/json"];
type PresenceResponse = paths["/v1/auth/me/presence"]["put"]["responses"][200]["content"]["application/json"];

let requestCounter = 0;

export function errorBody(code: ErrorResponse["error"]["code"], message: string): ErrorResponse {
  requestCounter += 1;
  return { error: { code, message, requestId: `mock-${requestCounter}` } };
}

/** Resolves the mock user from the Authorization header, or null when missing/invalid/expired. */
function authenticate(request: Request): User | null {
  const header = request.headers.get("Authorization");
  const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : null;
  if (!token || isTokenExpired(token)) return null;
  const claims = decodeAccessToken(token);
  return mockUsers.find((user) => user.id === claims?.sub && user.active) ?? null;
}

const unauthorized = () =>
  HttpResponse.json(errorBody("UNAUTHORIZED", "Token ausente, inválido ou expirado"), { status: 401 });

/** Builds the handlers for a given API base URL (the app uses NEXT_PUBLIC_API_URL). */
export function createHandlers(baseUrl: string = env.apiUrl) {
  const url = (path: string) => `${baseUrl.replace(/\/+$/, "")}${path}`;

  return [
    http.get(url("/health"), () =>
      HttpResponse.json<HealthResponse>({ status: "ok", uptimeSeconds: 42, checks: { db: "ok", redis: "ok" } }),
    ),

    http.post(url("/v1/auth/login"), async ({ request }) => {
      const body = (await request.json()) as { email?: string; password?: string };
      const user = mockUsers.find((candidate) => candidate.email === body.email?.toLowerCase());
      if (!user || !user.active || body.password !== MOCK_PASSWORD) {
        return HttpResponse.json(errorBody("UNAUTHORIZED", "Credenciais inválidas"), { status: 401 });
      }
      return HttpResponse.json<LoginResponse>({
        accessToken: createMockToken(user),
        tokenType: "Bearer",
        user: { ...user, lastLoginAt: new Date().toISOString() },
      });
    }),

    http.get(url("/v1/auth/me"), ({ request }) => {
      const user = authenticate(request);
      return user ? HttpResponse.json<User>(user) : unauthorized();
    }),

    http.put(url("/v1/auth/me/presence"), async ({ request }) => {
      const user = authenticate(request);
      if (!user) return unauthorized();
      const body = (await request.json()) as PresenceBody;
      return HttpResponse.json<PresenceResponse>({ ...user, online: body.online });
    }),
  ];
}

export const handlers = createHandlers();
