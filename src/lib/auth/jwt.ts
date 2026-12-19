export interface AccessTokenClaims {
  sub?: string;
  tid?: string;
  role?: string;
  /** Expiry in seconds since epoch. */
  exp?: number;
}

function base64UrlDecode(segment: string): string {
  const base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * Reads the JWT payload without verifying it. Only used for UX (when to expire the session);
 * the API is the authority and answers 401 for any invalid token.
 */
export function decodeAccessToken(token: string): AccessTokenClaims | null {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const payload: unknown = JSON.parse(base64UrlDecode(parts[1]));
    return typeof payload === "object" && payload !== null ? (payload as AccessTokenClaims) : null;
  } catch {
    return null;
  }
}

/** Expiry as epoch milliseconds, or null when the token has no readable `exp`. */
export function getTokenExpiry(token: string): number | null {
  const exp = decodeAccessToken(token)?.exp;
  return typeof exp === "number" && Number.isFinite(exp) ? exp * 1000 : null;
}

export function isTokenExpired(token: string, now: number = Date.now()): boolean {
  const expiry = getTokenExpiry(token);
  return expiry === null || expiry <= now;
}
