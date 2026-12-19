/** Public runtime configuration. Values are inlined at build time by Next.js. */
export const env = {
  apiUrl: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001",
  socketUrl:
    process.env.NEXT_PUBLIC_SOCKET_URL ??
    process.env.NEXT_PUBLIC_API_URL ??
    "http://localhost:3001",
  /** When "enabled", requests are answered by MSW in the browser and the socket stays off. */
  apiMocking: process.env.NEXT_PUBLIC_API_MOCKING === "enabled",
} as const;
