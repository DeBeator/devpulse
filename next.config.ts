import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    formats: ["image/avif", "image/webp"],
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "framer-motion", "recharts", "date-fns"],
  },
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
