import { ApiError, describeApiError } from "@/lib/api";

/**
 * For business-rule errors the API already sends a Portuguese message meant for the attendant
 * (e.g. "Conversa atendida por outro atendente", "Assuma a conversa antes de responder").
 */
export function actionErrorMessage(error: unknown): string {
  if (
    error instanceof ApiError &&
    (error.code === "FORBIDDEN" ||
      error.code === "CONFLICT" ||
      error.code === "UNPROCESSABLE" ||
      error.code === "SERVICE_UNAVAILABLE") &&
    error.message
  ) {
    return error.message;
  }
  return describeApiError(error);
}
