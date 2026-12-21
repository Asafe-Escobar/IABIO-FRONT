import type { SessionUser, User } from "@/lib/api/types";

export const MOCK_TENANT_ID = "6f1c2d1e-8a4b-4c3d-9e2f-1a2b3c4d5e6f";
/** Password accepted by the mocked login for every mock user. */
export const MOCK_PASSWORD = "iabio123";

export const mockUsers: User[] = [
  {
    id: "0b7e1f2a-3c4d-4e5f-8a9b-0c1d2e3f4a5b",
    tenantId: MOCK_TENANT_ID,
    name: "Ana Administradora",
    email: "admin@iabio.dev",
    role: "admin",
    online: true,
    active: true,
    mustChangePassword: false,
    lastLoginAt: "2026-12-18T12:00:00.000Z",
    createdAt: "2026-01-10T12:00:00.000Z",
  },
  {
    id: "1c8f2a3b-4d5e-4f6a-9b0c-1d2e3f4a5b6c",
    tenantId: MOCK_TENANT_ID,
    name: "Gustavo Gestor",
    email: "gestor@iabio.dev",
    role: "manager",
    online: true,
    active: true,
    mustChangePassword: false,
    lastLoginAt: "2026-12-17T12:00:00.000Z",
    createdAt: "2026-02-10T12:00:00.000Z",
  },
  {
    id: "2d9a3b4c-5e6f-4a7b-8c1d-2e3f4a5b6c7d",
    tenantId: MOCK_TENANT_ID,
    name: "Bruna Atendente",
    email: "atendente@iabio.dev",
    role: "agent",
    online: false,
    active: true,
    mustChangePassword: false,
    lastLoginAt: null,
    createdAt: "2026-03-10T12:00:00.000Z",
  },
  {
    id: "3e0b4c5d-6f7a-4b8c-9d2e-3f4a5b6c7d8e",
    tenantId: MOCK_TENANT_ID,
    name: "Dra. Helena Médica",
    email: "medico@iabio.dev",
    role: "doctor",
    online: true,
    active: true,
    mustChangePassword: false,
    lastLoginAt: "2026-12-18T12:00:00.000Z",
    createdAt: "2026-04-10T12:00:00.000Z",
  },
  {
    id: "4f1c5d6e-7a8b-4c9d-8e3f-4a5b6c7d8e9f",
    tenantId: MOCK_TENANT_ID,
    name: "Paulo Paciente",
    email: "paciente@iabio.dev",
    role: "patient",
    online: false,
    active: true,
    mustChangePassword: false,
    lastLoginAt: "2026-12-18T12:00:00.000Z",
    createdAt: "2026-05-10T12:00:00.000Z",
  },
];

function base64Url(value: string): string {
  return btoa(value).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The API session shape (`GET /v1/auth/me`) for a mock institution user. */
export function sessionUser(user: User, online = user.online): SessionUser {
  return {
    ...user,
    online,
    kind: "user",
    activeTenant: { id: user.tenantId, name: "Empresa Demo", status: "active" },
  };
}

/** Builds an unsigned JWT-shaped token with the same claims as the API (sub, tid, role, exp). */
export function createMockToken(user: User, expiresInSeconds = 12 * 60 * 60, now = Date.now()): string {
  const header = base64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64Url(
    JSON.stringify({
      sub: user.id,
      tid: user.tenantId,
      role: user.role,
      iat: Math.floor(now / 1000),
      exp: Math.floor(now / 1000) + expiresInSeconds,
    }),
  );
  return `${header}.${payload}.mock-signature`;
}
