/**
 * Aliases for schemas generated from the API's OpenAPI (src/lib/api/schema.d.ts).
 * Never hand-write response types: regenerate with `pnpm api:types`.
 */
import type { components, paths } from "./schema";

type Schemas = components["schemas"];

export type ErrorResponse = Schemas["ErrorResponse"];
export type ApiErrorCode = ErrorResponse["error"]["code"];
export type User = Schemas["User"];
export type UserRole = User["role"];
/** GET /v1/auth/me: an institution user, or the platform super admin (inside a tenant or not). */
export type SessionUser = Schemas["Session"];
/** A session acting inside a tenant (every page outside /platform). */
export type TenantSession = SessionUser & { role: UserRole; tenantId: string };
export type Contact = Schemas["Contact"];
export type Opportunity = Schemas["Opportunity"];
export type OpportunityDetail = Schemas["OpportunityDetail"];
export type Qualification = Schemas["Qualification"];
export type Conversation = Schemas["Conversation"];
export type Message = Schemas["Message"];
export type Handoff = Schemas["Handoff"];
export type KnowledgeDoc = Schemas["KnowledgeDoc"];

export type LoginRequest =
  paths["/v1/auth/login"]["post"]["requestBody"]["content"]["application/json"];
export type LoginResponse =
  paths["/v1/auth/login"]["post"]["responses"][200]["content"]["application/json"];

export type ReportOverview = paths["/v1/reports/overview"]["get"]["responses"][200]["content"]["application/json"];
