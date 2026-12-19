import { describe, expect, it } from "vitest";

import { createMockToken, mockUsers } from "@/mocks/fixtures";

import { decodeAccessToken, getTokenExpiry, isTokenExpired } from "./jwt";

const user = mockUsers[0]!;

describe("jwt helpers", () => {
  it("reads the API claims", () => {
    const now = Date.UTC(2026, 11, 18, 12);
    const token = createMockToken(user, 3600, now);
    expect(decodeAccessToken(token)).toMatchObject({ sub: user.id, tid: user.tenantId, role: user.role });
    expect(getTokenExpiry(token)).toBe(now + 3600 * 1000);
  });

  it("detects expiry", () => {
    const now = Date.UTC(2026, 11, 18, 12);
    const token = createMockToken(user, 60, now);
    expect(isTokenExpired(token, now)).toBe(false);
    expect(isTokenExpired(token, now + 60_000)).toBe(true);
  });

  it("treats malformed tokens as expired", () => {
    expect(decodeAccessToken("not-a-jwt")).toBeNull();
    expect(decodeAccessToken("a.!!!.c")).toBeNull();
    expect(isTokenExpired("not-a-jwt")).toBe(true);
  });
});
