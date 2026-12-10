import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Don't let `next dev` write AGENTS.md: no agent rules block, no upgrade-reminder block.
  agentRules: false,
  experimental: { agentUpgrade: false },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
