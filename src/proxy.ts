// Guests opening an app page are sent to /login?next=<page> before anything renders.
export { auth as proxy } from '@/server/auth';

export const config = {
  matcher: ['/calendar/:path*', '/events/:path*'],
};
