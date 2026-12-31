import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dev badge covers the footer. Errors still show.
  devIndicators: false,
  // Build plain files into out/. There is no server.
  output: "export",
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
