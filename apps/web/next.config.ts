import type { NextConfig } from "next";

/**
 * Remote hosts next/image may optimize (Cloudinary by default). Offer images
 * render with a plain <img>, so admins can paste any https image URL.
 */
const imageHosts = (process.env.NEXT_PUBLIC_IMAGE_HOSTS ?? "res.cloudinary.com")
  .split(",")
  .map((host) => host.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Lets phones on the same Wi-Fi load the dev server via the computer's LAN IP.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*"],
  partialPrefetching: true,
  // Mongoose loads drivers dynamically; keep it out of the server bundle.
  serverExternalPackages: ["mongoose", "web-push"],
  // The security headers helmet used to add on the standalone API.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          // Razorpay Checkout opens popups (UPI apps, netbanking) that must keep window.opener.
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
    ];
  },
  // Old District VIII routes, now sections of the home page or the booking flow.
  async redirects() {
    return [
      { source: "/home", destination: "/", permanent: true },
      { source: "/food", destination: "/", permanent: true },
      { source: "/my-booking", destination: "/my-bookings", permanent: true },
      { source: "/pool", destination: "/book?game=pool", permanent: true },
      { source: "/ps5", destination: "/book?game=ps5", permanent: true },
      { source: "/snooker", destination: "/book?game=snooker", permanent: true },
    ];
  },
  images: {
    remotePatterns: imageHosts.map((hostname) => ({ protocol: "https", hostname })),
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
