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
    return [{ source: "/themes/portfolio/:path*", destination: "/themes/groundwork/:path*", permanent: true }];
  },
  async headers() {
    return [
      {
        source: "/stall-order/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "no-store, max-age=0" },
        ],
      },
    ];
  },
};

export default nextConfig;
