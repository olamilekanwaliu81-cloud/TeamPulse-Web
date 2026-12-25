import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The landing page is a static file made from ../landing/index.html (npm run landing).
  async rewrites() {
    return [{ source: "/", destination: "/landing.html" }];
  },
  poweredByHeader: false,
  // The blank 2027 plan files are read from disk by the download route.
  outputFileTracingIncludes: { "/plan-files/*": ["./assets/plan-2027/*.pdf"] },
  // Filled plans are uploaded through a server action (the app accepts 4 MB; the rest is form overhead).
  experimental: { serverActions: { bodySizeLimit: "4.4mb" } },
  // Without this Next.js can pick up a stray package-lock.json from a parent folder.
  turbopack: { root: process.cwd() },
};

export default nextConfig;
