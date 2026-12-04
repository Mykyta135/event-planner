import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Dev logs every server function call with its arguments, which would print passwords.
  logging: { serverFunctions: false },
  headers() {
    return Promise.resolve([
      {
        source: '/:path*',
        // The Content-Security-Policy needs a nonce per request, so the proxy sends it.
        // Vercel already sends HSTS.
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ]);
  },
};

export default nextConfig;
