import 'server-only';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { auth } from '@/server/auth';

/**
 * The signed-in user's id for server-component reads; guests go to /login. Cached per request,
 * so a layout and a page asking for it share one session lookup.
 */
export const requireUserId = cache(async (): Promise<string> => {
  const session = await auth();
  if (!session) redirect('/login');
  return session.user.id;
});
