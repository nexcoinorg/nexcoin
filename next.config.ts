import os from "os";
import type { NextConfig } from "next";

function getDynamicDevOrigins(): string[] {
  const origins = new Set<string>([
    "localhost",
    "127.0.0.1",
    "10.*.*.*",
    "192.168.*.*",
    "172.*.*.*",
    "*.local",
    "*.ngrok-free.app",
    "*.ngrok-free.dev",
    "*.ngrok.io",
    "*.trycloudflare.com",
    "*.loca.lt",
    "*.devtunnels.ms",
  ]);

  // Include active LAN IPv4 addresses so phones on the same Wi-Fi/hotspot can load dev bundles
  const nets = os.networkInterfaces();
  for (const entries of Object.values(nets)) {
    for (const net of entries ?? []) {
      if (net.family === "IPv4" && !net.internal && net.address) {
        origins.add(net.address);
      }
    }
  }

  // Also include NEXT_PUBLIC_APP_URL hostname if configured
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (appUrl) {
    try {
      origins.add(new URL(appUrl).hostname.toLowerCase());
    } catch {
      // Ignore malformed custom URL
    }
  }

  return Array.from(origins);
}

const nextConfig: NextConfig = {
  allowedDevOrigins: getDynamicDevOrigins(),
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Permissions-Policy",
            value: "display-capture=()",
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'",
          },
        ],
      },
    ];
  },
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
