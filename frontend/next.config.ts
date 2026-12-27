import type { NextConfig } from 'next';

/**
 * The frontend talks to the NestJS API at `${NEXT_PUBLIC_API_URL}/api`.
 * `output: 'standalone'` keeps the runtime image small; the Dockerfile copies
 * `.next/standalone` and `.next/static` only.
 */
const nextConfig: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
  // The API is reached directly from the browser, so no image proxy is needed.
  images: { unoptimized: true },
  // Lint runs as its own command (`npm run lint`) with the flat ESLint config;
  // type errors still fail the production build.
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: false },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
      // The public pages are client-rendered shells with no per-visitor data, so
      // the CDN can answer repeat visits instead of provisioning a function for
      // each one. Signed-in screens are deliberately not in this list.
      {
        source: '/(|medicines|login|register|register/:path*|store/:path*)',
        headers: [{ key: 'Cache-Control', value: 'public, s-maxage=60, stale-while-revalidate=600' }],
      },
    ];
  },
};

export default nextConfig;
