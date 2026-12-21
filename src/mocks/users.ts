/**
 * In-memory mock of the institution Users screen (admin/master only): list, invite with
 * role + clinical specialty or patient link (temporary password shown once) and activate/deactivate.
 */
import { HttpResponse, http } from "msw";

import type { ErrorResponse, User } from "@/lib/api/types";

import { MOCK_TENANT_ID, mockUsers } from "./fixtures";

interface Helpers {
  url: (path: string) => string;
  authenticate: (request: Request) => User | null;
  errorBody: (code: ErrorResponse["error"]["code"], message: string) => ErrorResponse;
}

type Specialty = "physician" | "nutritionist" | "nurse";
export type ManagedUser = User & { clinicalSpecialty: Specialty | null; patientContactId: string | null };

const EXTRA: ManagedUser[] = [
  {
    id: "5a2d4c6e-8b9f-4d1a-9e3b-6c7d8e9f0a1b",
    tenantId: MOCK_TENANT_ID,
    name: "Dr. Rafael Nutricionista",
    email: "nutri@iabio.dev",
    role: "doctor",
    online: true,
    active: true,
    mustChangePassword: false,
    lastLoginAt: "2026-12-18T12:00:00.000Z",
    createdAt: "2026-04-20T12:00:00.000Z",
    clinicalSpecialty: "nutritionist",
    patientContactId: null,
  },
  {
    id: "6b3e5d7f-9c0a-4e2b-8f4c-7d8e9f0a1b2c",
    tenantId: MOCK_TENANT_ID,
    name: "Enf. Carla Enfermeira",
    email: "enfermeira@iabio.dev",
    role: "doctor",
    online: false,
    active: true,
    mustChangePassword: false,
    lastLoginAt: null,
    createdAt: "2026-04-25T12:00:00.000Z",
    clinicalSpecialty: "nurse",
    patientContactId: null,
  },
];

function seed(): ManagedUser[] {
  const fromFixtures: ManagedUser[] = mockUsers.map((u) => ({
    ...u,
    clinicalSpecialty: u.role === "doctor" ? "physician" : null,
    patientContactId: u.role === "patient" ? "p-0001" : null,
  }));
  return [...fromFixtures, ...EXTRA];
}

export let usersDb: ManagedUser[] = seed();
export function resetUsersDb(): void {
  usersDb = seed();
}

const SPECS: readonly string[] = ["physician", "nutritionist", "nurse"];
const ROLES: readonly string[] = ["admin", "manager", "agent", "doctor", "patient"];

export function createUserHandlers({ url, authenticate, errorBody }: Helpers) {
  const guard = (request: Request) => {
    const user = authenticate(request);
    if (!user) return { error: HttpResponse.json(errorBody("UNAUTHORIZED", "Token ausente, inválido ou expirado"), { status: 401 }) };
    if (user.role !== "admin") return { error: HttpResponse.json(errorBody("FORBIDDEN", "Perfil sem permissão para esta ação"), { status: 403 }) };
    return { user };
  };

  return [
    http.get(url("/v1/users"), ({ request }) => {
      const g = guard(request);
      return g.error ?? HttpResponse.json({ items: usersDb });
    }),
    http.post(url("/v1/users"), async ({ request }) => {
      const g = guard(request);
      if (g.error) return g.error;
      const body = (await request.json()) as { name?: string; email?: string; role?: string; clinicalSpecialty?: string; clinicalDirector?: boolean; patientContactId?: string };
      const name = body.name?.trim() ?? "";
      const email = body.email?.trim().toLowerCase() ?? "";
      const role = body.role ?? "";
      if (!name || !email || !ROLES.includes(role)) return HttpResponse.json(errorBody("BAD_REQUEST", "Nome, e-mail e perfil são obrigatórios"), { status: 400 });
      if (usersDb.some((u) => u.email === email)) return HttpResponse.json(errorBody("CONFLICT", "E-mail já cadastrado"), { status: 409 });
      if (role === "patient" && !body.patientContactId) return HttpResponse.json(errorBody("UNPROCESSABLE", "Usuário do portal do paciente precisa de patientContactId"), { status: 422 });
      if (role === "doctor" && body.clinicalSpecialty && !SPECS.includes(body.clinicalSpecialty)) return HttpResponse.json(errorBody("BAD_REQUEST", "Especialidade clínica inválida"), { status: 400 });
      const user: ManagedUser = {
        id: crypto.randomUUID(),
        tenantId: MOCK_TENANT_ID,
        name,
        email,
        role: role as User["role"],
        online: false,
        active: true,
        mustChangePassword: true,
        lastLoginAt: null,
        createdAt: new Date().toISOString(),
        clinicalSpecialty: role === "doctor" ? ((body.clinicalSpecialty as Specialty | undefined) ?? "physician") : null,
        patientContactId: role === "patient" ? (body.patientContactId ?? null) : null,
      };
      usersDb.push(user);
      return HttpResponse.json({ ...user, temporaryPassword: "Temp#2026abc" }, { status: 201 });
    }),
    http.patch(url("/v1/users/:id"), async ({ request, params }) => {
      const g = guard(request);
      if (g.error) return g.error;
      const user = usersDb.find((u) => u.id === params.id);
      if (!user) return HttpResponse.json(errorBody("NOT_FOUND", "Usuário não encontrado"), { status: 404 });
      const body = (await request.json()) as { name?: string; role?: User["role"]; active?: boolean; clinicalSpecialty?: Specialty; clinicalDirector?: boolean };
      if ((body.clinicalSpecialty !== undefined || body.clinicalDirector !== undefined) && (body.role ?? user.role) !== "doctor") {
        return HttpResponse.json(errorBody("UNPROCESSABLE", "Especialidade clínica e direção clínica valem apenas para profissionais clínicos"), { status: 422 });
      }
      if (body.name !== undefined) user.name = body.name.trim();
      if (body.role !== undefined) {
        user.role = body.role;
        if (body.role !== "doctor") {
          user.clinicalSpecialty = null;
          user.patientContactId = null;
        }
      }
      if (body.active !== undefined) {
        user.active = body.active;
        if (!body.active) user.online = false;
      }
      if (body.clinicalSpecialty !== undefined) user.clinicalSpecialty = body.clinicalSpecialty;
      return HttpResponse.json(user);
    }),
  ];
}
