import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@myhealth/clinical-core"],
  output: "standalone",
};

export default nextConfig;
