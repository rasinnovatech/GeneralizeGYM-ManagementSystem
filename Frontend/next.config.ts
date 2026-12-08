import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import type { NextConfig } from "next";
import withSerwistInit from "@serwist/next";

const revision =
  spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf-8" }).stdout?.trim() || randomUUID();

const withSerwist = withSerwistInit({
  swSrc: "app/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV === "development",
  // Let Serwist auto-register so the build warning goes away.
  // (We remove our custom registrar to ensure there's only ONE registration path.)
  register: true,
  additionalPrecacheEntries: [
    // IMPORTANT: Do not precache onboarding/boot pages.
    // When offline, we must always show the offline/error experience instead of cached onboarding.
    { url: "/~offline", revision },
    // Serve manifest from precache to avoid rate-limit loops breaking installability.
    { url: "/manifest.webmanifest", revision },
    // Ensure the PWA splash art is available offline.
    { url: "/icons/member.png", revision },
  ],
});

if (!process.env.BACKEND_URL) {
  throw new Error("BACKEND_URL is not set in the Frontend .env file.");
}

// A trailing slash would produce `//api/...`, which Vercel answers with a 308 back to
// `/api/...` on the website's own domain: an endless redirect that breaks every API call.
const backendUrl = process.env.BACKEND_URL.trim().replace(/\/+$/, "");

const nextConfig: NextConfig = {
  // Trace production deps into `.next/standalone` — small image vs copying full `node_modules`
  // (avoids BuildKit "parent snapshot does not exist" failures on constrained VPS disks).
  output: "standalone",
  experimental: {
    // Match nginx's client_max_body_size 20M (used for file uploads in production).
    // Without this, Next.js's default ~1 MB limit would reject large uploads in dev.
    serverActions: {
      bodySizeLimit: "20mb",
    },
  },
  // NOTE: "Unable to add filesystem: <illegal path>" in the browser console is a
  // known cosmetic warning when running Next.js 15/16 inside Docker on Windows.
  // It comes from the "Open in Editor" overlay feature trying to mount /app/...
  // via the browser File System Access API — harmless, no config toggle exists yet.
  // To hide it: DevTools → Console filter → type  -filesystem
  async rewrites() {
    // Behind nginx (docker-compose.yml) /api/* is intercepted before it reaches Next.js,
    // so this rule is harmless there. On Vercel (no nginx) it proxies /api/* to the backend,
    // which keeps auth cookies first-party on the frontend domain.
    return [
      {
        source: "/api/:path*",
        destination: `${backendUrl}/api/:path*`,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      {
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }],
      },
    ];
  },
};

export default withSerwist(nextConfig);
