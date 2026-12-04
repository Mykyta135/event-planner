import { NextResponse } from 'next/server';
import { auth } from '@/server/auth';

const APP_PAGES = ['/calendar', '/events'];

function isAppPage(pathname: string): boolean {
  return APP_PAGES.some((page) => pathname === page || pathname.startsWith(`${page}/`));
}

/**
 * Only scripts carrying this request's nonce run, plus what they load ('strict-dynamic'), so an
 * injected <script> does nothing. Next reads the nonce from the request header and puts it on its
 * own tags. Styles stay open: Emotion and FullCalendar inject <style> tags without one.
 */
function contentSecurityPolicy(nonce: string): string {
  // React's dev build uses eval to rebuild server error stacks; production never does.
  const devEval = process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : '';
  return [
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${devEval}`,
    // No page can frame the app to trick a click on "Delete", and an injected <base> or <object>
    // can't redirect scripts or load plugins.
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "object-src 'none'",
  ].join('; ');
}

// Guests opening an app page go to /login?next=<page> before anything renders. This is only a
// convenience: every procedure and query checks the session again. Every page gets a fresh nonce.
export const proxy = auth((request) => {
  const { pathname, search } = request.nextUrl;
  if (!request.auth && isAppPage(pathname)) {
    const loginUrl = new URL('/login', request.nextUrl);
    loginUrl.searchParams.set('next', `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  const policy = contentSecurityPolicy(btoa(crypto.randomUUID()));
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('Content-Security-Policy', policy);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', policy);
  return response;
});

export const config = {
  // Pages only: API routes, build assets and link prefetches carry no HTML to protect.
  matcher: [
    {
      source: '/((?!api|_next/static|_next/image|favicon.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
