import type { NextConfig } from "next";

const config: NextConfig = {
  output: "export",
  devIndicators: false,
  poweredByHeader: false,
  turbopack: { root: import.meta.dirname },
};
export default config;
