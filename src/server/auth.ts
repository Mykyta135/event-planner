import 'server-only';
import NextAuth, { CredentialsSignin } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import Google from 'next-auth/providers/google';
import { loginSchema } from '@/features/auth/schemas';
import { verifyCredentialsWithLimit } from '@/features/auth/sign-in-limits';
import { hasPasswordAccount, upsertGoogleUser, userExists } from '@/features/auth/users';
import { env } from '@/server/env';
import { clientIp } from '@/server/rate-limit';

export const isGoogleEnabled = Boolean(env.AUTH_GOOGLE_ID && env.AUTH_GOOGLE_SECRET);

/** The login page's `?error` when Google was refused for an email with a password account. */
export const PASSWORD_ACCOUNT_ERROR = 'PasswordAccount';

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: env.AUTH_SECRET,
  // A week instead of Auth.js's 30 days: a stolen cookie stays useful for less time. The expiry
  // slides, so someone who uses the app weekly stays signed in.
  session: { strategy: 'jwt', maxAge: 7 * 24 * 60 * 60 },
  pages: { signIn: '/login', error: '/login' },
  logger: {
    // A wrong password is an expected outcome, not a server error worth a stack trace.
    error(error) {
      if (!(error instanceof CredentialsSignin)) console.error(error);
    },
  },
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      // The limit is checked here, not in the login action, because the Auth.js route
      // (/api/auth/callback/credentials) reaches this too.
      async authorize(credentials, request) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;
        return verifyCredentialsWithLimit({ ...parsed.data, ip: clientIp(request.headers) });
      },
    }),
    ...(isGoogleEnabled
      ? [Google({ clientId: env.AUTH_GOOGLE_ID, clientSecret: env.AUTH_GOOGLE_SECRET })]
      : []),
  ],
  callbacks: {
    // Google signs in only with a verified email and never to a password account: registration
    // doesn't verify emails, so that account may be someone else's trap waiting for the owner.
    async signIn({ account, profile }) {
      if (account?.provider !== 'google') return true;
      if (profile?.email_verified !== true || !profile.email) return false;
      if (await hasPasswordAccount(profile.email.toLowerCase())) {
        return `/login?error=${PASSWORD_ACCOUNT_ERROR}`;
      }
      return true;
    },
    // Runs with `account` only at sign-in. Credentials users already carry our id in `sub`;
    // Google users carry Google's id, so it is swapped for ours after the upsert.
    async jwt({ token, account, profile }) {
      if (account?.provider === 'google' && profile?.email) {
        const user = await upsertGoogleUser({
          email: profile.email.toLowerCase(),
          name: (profile.name ?? profile.email).slice(0, 100),
          image: typeof profile.picture === 'string' ? profile.picture.slice(0, 2048) : null,
        });
        token.sub = user.id;
        return token;
      }
      // A JWT can't be revoked, so every read checks that its account still exists. After the
      // account is deleted on one device, `null` clears the cookie on the others.
      if (!token.sub || !(await userExists(token.sub))) return null;
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      return session;
    },
    // Used only by the proxy, as an optimistic check: every procedure verifies the session again.
    authorized({ request, auth: session }) {
      if (session?.user) return true;
      const loginUrl = new URL('/login', request.nextUrl);
      loginUrl.searchParams.set('next', `${request.nextUrl.pathname}${request.nextUrl.search}`);
      return Response.redirect(loginUrl);
    },
  },
});
