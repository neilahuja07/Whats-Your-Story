import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Disable Vercel image optimization proxy to prevent 402 Payment Required errors
    // when hitting Vercel's free tier quota. Supabase Storage is already served via Cloudflare CDN.
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      // Story cover photographs are served from the public Supabase Storage
      // bucket (https://<project-ref>.supabase.co/storage/v1/...).
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
      {
        protocol: "https",
        hostname: "**.supabase.co",
      },
    ],
  },
};

export default nextConfig;
