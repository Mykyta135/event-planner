import 'server-only';
import { env } from '@/server/env';

const RESEND_ENDPOINT = 'https://api.resend.com/emails';
// Below the platform's function limit, so a slow Resend fails the request instead of hanging it.
const SEND_TIMEOUT_MS = 10_000;

/** False when the Resend settings are missing: features that need email are hidden then. */
export const isEmailEnabled = Boolean(env.RESEND_API_KEY && env.EMAIL_FROM && env.APP_URL);

export type EmailMessage = { to: string; subject: string; text: string };

/**
 * Sends a plain-text email through Resend's HTTP API. Throws when email is not configured or Resend
 * refuses; the error names only the status, never the address or the key.
 */
export async function sendEmail({ to, subject, text }: EmailMessage): Promise<void> {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) throw new Error('Email is not configured');

  const response = await fetch(RESEND_ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject, text }),
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Resend refused the email with status ${response.status}`);
}

/** An absolute link to a page of this app, for emails. `path` starts with `/`. */
export function appUrl(path: string): string {
  if (!env.APP_URL) throw new Error('APP_URL is not set');

  const base = new URL(env.APP_URL);
  const url = new URL(path, base);
  // `//host` and `/\host` resolve to another host; a link in our email must never leave the app.
  if (!path.startsWith('/') || url.origin !== base.origin) {
    throw new Error('appUrl takes a path on this app');
  }
  return url.toString();
}
