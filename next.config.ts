import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["vaultless"],
  outputFileTracingIncludes: {
    "/api/jobs/worker": ["./node_modules/vaultless/dist/**/*", "./node_modules/vaultless/package.json"],
    "/api/cron/sync": ["./node_modules/vaultless/dist/**/*", "./node_modules/vaultless/package.json"],
    "/api/repositories/[id]/security/scan": [
      "./node_modules/vaultless/dist/**/*",
      "./node_modules/vaultless/package.json",
    ],
  },
};

export default nextConfig;
