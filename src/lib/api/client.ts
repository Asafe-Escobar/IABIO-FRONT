import createClient, { type Middleware } from "openapi-fetch";

import type { paths } from "./schema";
import type { ApiErrorCode, ErrorResponse } from "./types";

export type ApiClient = ReturnType<typeof createClient<paths>>;

export interface ApiClientOptions {
  baseUrl: string;
  /** Returns the current access token, or null when signed out. */
  getToken: () => string | null;
  /**
   * Called when an authenticated request gets 401. There is no refresh token:
   * the session is over and the user must sign in again.
   */
  onUnauthorized?: () => void;
  /** Runs before every request; e.g. waits for the MSW worker in mock mode. */
  beforeFetch?: () => Promise<void>;
}

/** Paths whose 401 means "wrong credentials", not "session expired". */
const PUBLIC_PATHS = new Set<string>(["/v1/auth/login", "/v1/auth/totp"]);
/** A 401 here means "current password is wrong", not an expired session. */
const NO_SIGN_OUT_PATHS = new Set<string>(["/v1/auth/password"]);

/**
 * Applies the same 401 rule as the API middleware to raw `fetch` calls (e.g. multipart uploads):
 * ends the session only when the rejected request was sent with the current token (or no token).
 */
export function handleRawUnauthorized(sentAuthorization: string | null, getToken: () => string | null, onUnauthorized?: () => void): void {
  const token = getToken();
  if (sentAuthorization === null || token === null || sentAuthorization === `Bearer ${token}`) {
    onUnauthorized?.();
  }
}

export function createApiClient({ baseUrl, getToken, onUnauthorized, beforeFetch }: ApiClientOptions): ApiClient {
  const client = createClient<paths>({
    baseUrl: baseUrl.replace(/\/+$/, ""),
    // Resolve fetch on every call so test/dev interceptors (MSW) installed later still apply.
    fetch: async (request) => {
      await beforeFetch?.();
      return globalThis.fetch(request);
    },
  });

  const auth: Middleware = {
    onRequest({ request, schemaPath }) {
      const token = getToken();
      if (token && !PUBLIC_PATHS.has(schemaPath) && !request.headers.has("Authorization")) {
        request.headers.set("Authorization", `Bearer ${token}`);
      }
      return request;
    },
    onResponse({ request, response, schemaPath }) {
      if (response.status !== 401 || PUBLIC_PATHS.has(schemaPath) || NO_SIGN_OUT_PATHS.has(schemaPath)) return response;
      // Ignore a late 401 for a request sent with an older token (e.g. the user signed in
      // again while it was in flight): it must not end the new session.
      handleRawUnauthorized(request.headers.get("Authorization"), getToken, onUnauthorized);
      return response;
    },
  };

  client.use(auth);
  return client;
}

/** Error thrown by `unwrap` when the API answers with a non-2xx status or cannot be reached. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode | "NETWORK_ERROR" | "UNKNOWN";
  readonly requestId?: string;
  readonly details?: unknown;

  constructor(params: {
    status: number;
    code: ApiError["code"];
    message: string;
    requestId?: string;
    details?: unknown;
  }) {
    super(params.message);
    this.name = "ApiError";
    this.status = params.status;
    this.code = params.code;
    this.requestId = params.requestId;
    this.details = params.details;
  }
}

function isErrorResponse(value: unknown): value is ErrorResponse {
  if (typeof value !== "object" || value === null || !("error" in value)) return false;
  const error = (value as { error: unknown }).error;
  return typeof error === "object" && error !== null && "code" in error && "message" in error;
}

export function toApiError(error: unknown, response?: Response): ApiError {
  if (error instanceof ApiError) return error;
  const status = response?.status ?? 0;
  if (isErrorResponse(error)) {
    return new ApiError({
      status,
      code: error.error.code,
      message: error.error.message,
      requestId: error.error.requestId,
      details: error.error.details,
    });
  }
  if (!response) {
    return new ApiError({
      status: 0,
      code: "NETWORK_ERROR",
      message: error instanceof Error ? error.message : "Network error",
    });
  }
  return new ApiError({ status, code: "UNKNOWN", message: `Unexpected response (${status})` });
}

interface FetchResultLike {
  data?: unknown;
  error?: unknown;
  response: Response;
}

/**
 * Turns an openapi-fetch result into data or a thrown ApiError, which is what TanStack Query
 * expects. Network failures (fetch rejecting) also become ApiError with code NETWORK_ERROR.
 */
export async function unwrap<R extends FetchResultLike>(promise: Promise<R>): Promise<Exclude<R["data"], undefined>> {
  let result: R;
  try {
    result = await promise;
  } catch (cause) {
    throw toApiError(cause);
  }
  if (result.error !== undefined || !result.response.ok) {
    throw toApiError(result.error, result.response);
  }
  return result.data as Exclude<R["data"], undefined>;
}

/** Portuguese message for an API error, suitable for showing to the user. */
export function describeApiError(error: unknown): string {
  const apiError = error instanceof ApiError ? error : toApiError(error);
  switch (apiError.code) {
    case "NETWORK_ERROR":
      return "Não foi possível conectar à API. Verifique sua conexão e tente de novo.";
    case "UNAUTHORIZED":
      return "Sua sessão expirou. Entre novamente.";
    case "FORBIDDEN":
      return "Você não tem permissão para esta ação.";
    case "NOT_FOUND":
      return "Registro não encontrado.";
    case "RATE_LIMITED":
      return "Muitas tentativas. Aguarde um pouco e tente de novo.";
    case "SERVICE_UNAVAILABLE":
      return "Serviço indisponível no momento. Tente de novo em instantes.";
    case "VALIDATION_ERROR":
    case "BAD_REQUEST":
    case "UNPROCESSABLE":
      return apiError.message || "Dados inválidos.";
    case "CONFLICT":
      return apiError.message || "Conflito com o estado atual do registro.";
    default:
      return "Ocorreu um erro inesperado. Tente de novo.";
  }
}
