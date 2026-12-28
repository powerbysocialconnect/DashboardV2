/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    minimumCacheTTL: 60,
    remotePatterns: [
      { protocol: "https", hostname: "**.supabase.co" },
      { protocol: "https", hostname: "pixeocommerce.com" },
      { protocol: "https", hostname: "**.pixeocommerce.com" },
    ],
  },
  // The Portfolio theme was renamed Groundwork. Rows saved with the old photo folder still load.
  async redirects() {
    return [
      { source: "/themes/portfolio/:path*", destination: "/themes/groundwork/:path*", permanent: true },
      // Payout emails sent before this linked here.
      { source: "/dashboard/stall/money", destination: "/dashboard/stall/payouts", permanent: false },
    ];
  },
  // Private chat, held-price and buyer order links carry a signed token in the address: never cache them, never pass them on.
  async headers() {
    const privateLink = [
      { key: "Cache-Control", value: "private, no-store, max-age=0" },
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
    ];
    return [
      { source: "/stall-order/:path*", headers: privateLink },
      { source: "/stall-chat/:path*", headers: privateLink },
      { source: "/product/:id", has: [{ type: "query", key: "offer" }], headers: privateLink },
      { source: "/store/:subdomain/product/:id", has: [{ type: "query", key: "offer" }], headers: privateLink },
    ];
  },
};

export default nextConfig;
