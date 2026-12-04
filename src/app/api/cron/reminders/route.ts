import { createHash, timingSafeEqual } from 'node:crypto';
import { sendDueReminders } from '@/features/events/reminder-emails';
import { isEmailEnabled } from '@/server/email';
import { env } from '@/server/env';

function sha256(text: string): Buffer {
  return createHash('sha256').update(text).digest();
}

/**
 * Compared in constant time. Both sides are hashed first: `timingSafeEqual` needs equal lengths,
 * and comparing hashes doesn't reveal the secret's length either.
 */
function isScheduler(authorization: string | null, secret: string): boolean {
  return timingSafeEqual(sha256(authorization ?? ''), sha256(`Bearer ${secret}`));
}

/**
 * Sends the reminders that are due. Called every 10 minutes by the scheduler (a GitHub Actions
 * workflow) with `Authorization: Bearer <CRON_SECRET>`. Outside the proxy's matcher, like every
 * `/api` route: it carries no page, and a guest redirect would only get in the way.
 */
export async function GET(request: Request) {
  if (!isEmailEnabled || !env.CRON_SECRET) return new Response(null, { status: 404 });
  if (!isScheduler(request.headers.get('authorization'), env.CRON_SECRET)) {
    return new Response(null, { status: 401, headers: { 'WWW-Authenticate': 'Bearer' } });
  }
  return Response.json(await sendDueReminders());
}
