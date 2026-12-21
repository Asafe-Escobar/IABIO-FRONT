import "@testing-library/jest-dom/vitest";

import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll } from "vitest";

import { resetClinicalDb } from "@/mocks/clinical";
import { resetUsersDb } from "@/mocks/users";
import { resetAiChatDb } from "@/mocks/ai-chat";
import { resetMockDb } from "@/mocks/db";
import { server } from "@/mocks/node";

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  resetMockDb();
  resetClinicalDb();
  resetUsersDb();
  resetAiChatDb();
  window.localStorage.clear();
  window.sessionStorage.clear();
});
afterAll(() => server.close());

// jsdom lacks ResizeObserver (used by Radix Switch).
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
