import type { NextConfig } from "next";

/**
 * The app runs entirely in the browser, so it is built as a static export
 * (`next build` writes plain HTML/CSS/JS to `out/`) and can be hosted on any
 * static file host. Cache Components and Partial Prefetching are not supported
 * with static exports, so they stay off.
 */
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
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
