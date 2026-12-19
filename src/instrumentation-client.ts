// Browser-only entry that runs before the app hydrates. msw/browser has no server build, so the
// mock worker is started here and never imported by code that is also server-rendered.
import { env } from "@/lib/env";
import { setMockReady } from "@/mocks/ready";

if (env.apiMocking) {
  setMockReady(import("@/mocks/browser").then(({ startMockWorker }) => startMockWorker()));
}
