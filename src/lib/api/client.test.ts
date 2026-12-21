import { HttpResponse, http } from "msw";
import { describe, expect, it, vi } from "vitest";

import { server } from "@/mocks/node";

import { ApiError, createApiClient, describeApiError, unwrap } from "./client";

const BASE = "http://api.test";

function makeClient(token: string | null = "token-123") {
  const onUnauthorized = vi.fn();
  const client = createApiClient({ baseUrl: `${BASE}/`, getToken: () => token, onUnauthorized });
  return { client, onUnauthorized };
}

describe("createApiClient", () => {
  it("sends the bearer token on authenticated routes", async () => {
    let authorization: string | null = null;
    server.use(
      http.get(`${BASE}/v1/auth/me`, ({ request }) => {
        authorization = request.headers.get("Authorization");
        return HttpResponse.json({ error: { code: "NOT_FOUND", message: "x", requestId: "r" } }, { status: 404 });
      }),
    );
    const { client } = makeClient();
    await client.GET("/v1/auth/me");
    expect(authorization).toBe("Bearer token-123");
  });

  it("does not send a token to the login route", async () => {
    let authorization: string | null = "unset";
    server.use(
      http.post(`${BASE}/v1/auth/login`, ({ request }) => {
        authorization = request.headers.get("Authorization");
        return HttpResponse.json({ error: { code: "UNAUTHORIZED", message: "x", requestId: "r" } }, { status: 401 });
      }),
    );
    const { client } = makeClient();
    await client.POST("/v1/auth/login", { body: { email: "a@b.co", password: "x" } });
    expect(authorization).toBeNull();
  });

  it("omits the header when there is no token", async () => {
    let authorization: string | null = "unset";
    server.use(
      http.get(`${BASE}/v1/auth/me`, ({ request }) => {
        authorization = request.headers.get("Authorization");
        return HttpResponse.json({ error: { code: "UNAUTHORIZED", message: "x", requestId: "r" } }, { status: 401 });
      }),
    );
    const { client } = makeClient(null);
    await client.GET("/v1/auth/me");
    expect(authorization).toBeNull();
  });

  it("reports 401 on authenticated routes as an ended session", async () => {
    const { client, onUnauthorized } = makeClient();
    await client.GET("/v1/auth/me"); // mock handler rejects the fake token
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it("ignores a late 401 for a request sent with an older token", async () => {
    let token = "old-token";
    const onUnauthorized = vi.fn();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.get(`${BASE}/v1/auth/me`, async () => {
        await gate;
        return HttpResponse.json({ error: { code: "UNAUTHORIZED", message: "x", requestId: "r" } }, { status: 401 });
      }),
    );
    const client = createApiClient({ baseUrl: BASE, getToken: () => token, onUnauthorized });
    const pending = client.GET("/v1/auth/me");
    await new Promise((resolve) => setTimeout(resolve, 10));
    token = "new-token"; // user signed in again meanwhile
    release();
    await pending;
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("does not treat a failed login (401) as an ended session", async () => {
    const { client, onUnauthorized } = makeClient(null);
    const result = await client.POST("/v1/auth/login", { body: { email: "admin@iabio.dev", password: "wrong" } });
    expect(result.response.status).toBe(401);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});

describe("unwrap", () => {
  it("returns data on success", async () => {
    const { client } = makeClient(null);
    const data = await unwrap(client.POST("/v1/auth/login", { body: { email: "admin@iabio.dev", password: "iabio123" } }));
    expect("accessToken" in data && data.tokenType).toBe("Bearer");
    expect("accessToken" in data && data.user.role).toBe("admin");
  });

  it("throws ApiError with the API error code, message and requestId", async () => {
    server.use(
      http.post(`${BASE}/v1/auth/login`, () =>
        HttpResponse.json(
          { error: { code: "RATE_LIMITED", message: "Too many attempts", requestId: "req-9" } },
          { status: 429 },
        ),
      ),
    );
    const { client } = makeClient(null);
    const error = await unwrap(client.POST("/v1/auth/login", { body: { email: "a@b.co", password: "x" } })).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 429, code: "RATE_LIMITED", message: "Too many attempts", requestId: "req-9" });
    expect(describeApiError(error)).toMatch(/Muitas tentativas/);
  });

  it("turns network failures into NETWORK_ERROR", async () => {
    server.use(http.get(`${BASE}/v1/auth/me`, () => HttpResponse.error()));
    const { client } = makeClient();
    const error = await unwrap(client.GET("/v1/auth/me")).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 0, code: "NETWORK_ERROR" });
    expect(describeApiError(error)).toMatch(/Não foi possível conectar/);
  });

  it("handles non-JSON error bodies", async () => {
    server.use(http.get(`${BASE}/v1/auth/me`, () => new HttpResponse("Bad gateway", { status: 502 })));
    const { client } = makeClient();
    const error = await unwrap(client.GET("/v1/auth/me")).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ status: 502, code: "UNKNOWN" });
  });
});

describe("beforeFetch", () => {
  it("holds requests until it resolves (used to wait for the MSW worker)", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const beforeFetch = vi.fn(() => gate);
    const client = createApiClient({ baseUrl: BASE, getToken: () => null, beforeFetch });

    let settled = false;
    const pending = client.GET("/health").then((result) => {
      settled = true;
      return result;
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(settled).toBe(false);

    release();
    const result = await pending;
    expect(result.data?.status).toBe("ok");
    expect(beforeFetch).toHaveBeenCalledTimes(1);
  });
});
