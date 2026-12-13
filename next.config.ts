import type { NextConfig } from 'next'

const config: NextConfig = {
  // Bundle the CommonJS-to-ESM import in Firebase Auth. Vercel's server
  // runtime can reject jwks-rsa's native require('jose') on a cold start.
  transpilePackages: ['firebase-admin', 'jwks-rsa', 'jose'],
  poweredByHeader: false,
  devIndicators: false, // The floating badge covers Enter on small screens.
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
      ],
    },
  ],
}

export default config
