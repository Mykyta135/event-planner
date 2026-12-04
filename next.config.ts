import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Dev logs every server function call with its arguments, which would print passwords.
  logging: { serverFunctions: false },
};

export default nextConfig;
