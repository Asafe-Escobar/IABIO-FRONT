import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Always inline the flag (even when unset) so production builds drop the mock code paths.
  env: { NEXT_PUBLIC_API_MOCKING: process.env.NEXT_PUBLIC_API_MOCKING ?? "" },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    return [{ source: "/", destination: "/inbox", permanent: false }];
  },
};

export default nextConfig;
