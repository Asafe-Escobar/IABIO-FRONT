// Browser-only entry that runs before the app hydrates. msw/browser has no server build, so the
// mock worker is started here and never imported by code that is also server-rendered.
// The env check is inlined (not env.apiMocking) so production builds drop the mocks entirely.
import { setMockReady } from "@/mocks/ready";

if (process.env.NEXT_PUBLIC_API_MOCKING === "enabled") {
  setMockReady(import("@/mocks/browser").then(({ startMockWorker }) => startMockWorker()));
}
