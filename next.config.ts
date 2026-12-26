import type { NextConfig } from "next";

const config: NextConfig = {
  // The Docker image uses the self-contained build; everywhere else `next start` works as usual.
  output: process.env.BUILD_STANDALONE ? "standalone" : undefined,
  poweredByHeader: false,
  agentRules: false,
  serverExternalPackages: ["@libsql/client", "libsql", "sharp", "onnxruntime-node"],
  outputFileTracingIncludes: { "/**": ["./drizzle/**"] },
  outputFileTracingExcludes: { "/**": ["./.data/**", "./test-results/**"] },
  experimental: { serverActions: { bodySizeLimit: "9mb" } },
};

export default config;
