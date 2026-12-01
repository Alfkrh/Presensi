import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
    // Semua halaman dashboard/portal dirender penuh di klien, sehingga validasi
    // "instant navigation" selalu gagal prerender dan memunculkan overlay error
    // di dev (segment dropped from rendering). Validasi hanya dijalankan untuk
    // segmen yang memang opt-in lewat `export const instant`.
    instantInsights: {
      validationLevel: "manual-warning",
    },
  },
  async redirects() {
    return [
      // Web utama langsung mengarah ke login dashboard admin.
      { source: "/", destination: "/masuk", permanent: false },
    ];
  },
  cacheComponents: true,
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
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
