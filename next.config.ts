import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: { root: import.meta.dirname },
  // Bundle the HTTP database client. Next.js would otherwise link to it, which fails on exFAT drives.
  transpilePackages: ["@libsql/client"],
  // The local database must never travel with the code.
  outputFileTracingExcludes: { "/*": ["./data/**", "./.env*"] },
};

export default nextConfig;
