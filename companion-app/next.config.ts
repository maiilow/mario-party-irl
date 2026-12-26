import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets phones on the same Wi-Fi load the dev server's scripts (Next blocks other origins by default).
  allowedDevOrigins: ['192.168.*.*', '10.*.*.*', '*.local'],
  // The dev badge (bottom-left) covers the phone's tab bar while testing.
  devIndicators: false,
  experimental: {
    agentFeedback: true,
  },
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
