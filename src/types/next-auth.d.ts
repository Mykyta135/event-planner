import type { DefaultSession } from 'next-auth';

declare module 'next-auth' {
  interface Session {
    // Set in the session callback from the JWT `sub`; every ownership check uses it.
    user: { id: string } & DefaultSession['user'];
  }
}
