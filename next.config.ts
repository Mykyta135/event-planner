import type { NextConfig } from 'next';

// Not a full script policy: Next's and Emotion's inline tags would need a nonce on every page.
// These parts cost nothing: no page can frame the app to trick a click on "Delete", and an injected
// <base> or <object> tag can't redirect scripts or load plugins. Vercel already sends HSTS.
const contentSecurityPolicy = "frame-ancestors 'none'; base-uri 'self'; object-src 'none'";

const nextConfig: NextConfig = {
  // Dev logs every server function call with its arguments, which would print passwords.
  logging: { serverFunctions: false },
  headers() {
    return Promise.resolve([
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ]);
  },
};

export default nextConfig;
