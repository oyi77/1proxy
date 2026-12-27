import type { NextConfig } from "next";

const nextOutput = process.env.NEXT_OUTPUT;
const isStandalone = nextOutput === "standalone";

const basePath = "";

const nextConfig: NextConfig = {
  // Static export serves at site root (Pages: root, Docker: standalone).
  output: isStandalone ? "standalone" : "export",
  basePath,

  // Disable image optimization for static export
  images: {
    unoptimized: true,
  },

  typescript: {
    tsconfigPath: './tsconfig.json',
  },

  outputFileTracingRoot: process.cwd(),

  turbopack: {
    resolveExtensions: ['.web.tsx', '.web.ts', '.tsx', '.ts', '.web.js', '.js'],
  },
};

export default nextConfig;