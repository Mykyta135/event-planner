import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const emailEnv = {
  RESEND_API_KEY: 're_vitest_only_key',
  EMAIL_FROM: 'Event Planner <planner@example.com>',
  APP_URL: 'https://planner.example.com',
};
const message = { to: 'ann@example.com', subject: 'Reset your password', text: 'Open the link.' };

const fetchMock = vi.fn<typeof fetch>();

// The env is parsed once at import, so each configuration needs a fresh copy of the modules.
async function loadEmail(values: Partial<Record<keyof typeof emailEnv, string>>) {
  for (const name of Object.keys(emailEnv)) vi.stubEnv(name, undefined);
  for (const [name, value] of Object.entries(values)) vi.stubEnv(name, value);
  vi.resetModules();
  return import('@/server/email');
}

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue(new Response('{"id":"email-1"}', { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('sendEmail', () => {
  it('posts the message to Resend with the API key', async () => {
    const { isEmailEnabled, sendEmail } = await loadEmail(emailEnv);

    await sendEmail(message);

    expect(isEmailEnabled).toBe(true);
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer re_vitest_only_key');
    expect(new Headers(init?.headers).get('content-type')).toBe('application/json');
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(init?.body).toBe(
      JSON.stringify({
        from: emailEnv.EMAIL_FROM,
        to: [message.to],
        subject: message.subject,
        text: message.text,
      }),
    );
  });

  it('throws on an error answer without naming the address or the key', async () => {
    const { sendEmail } = await loadEmail(emailEnv);
    fetchMock.mockResolvedValue(new Response('{"message":"invalid"}', { status: 422 }));

    const error: unknown = await sendEmail(message).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(Error);
    expect(String(error)).toContain('422');
    expect(String(error)).not.toContain(message.to);
    expect(String(error)).not.toContain(emailEnv.RESEND_API_KEY);
  });

  it('throws without calling Resend when email is not configured', async () => {
    const { isEmailEnabled, sendEmail } = await loadEmail({});

    await expect(sendEmail(message)).rejects.toThrow('Email is not configured');
    expect(isEmailEnabled).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses to start with only part of the email settings', async () => {
    await expect(loadEmail({ RESEND_API_KEY: emailEnv.RESEND_API_KEY })).rejects.toThrow(
      'Set RESEND_API_KEY, EMAIL_FROM and APP_URL together, or none of them',
    );
  });
});

describe('appUrl', () => {
  it('builds links on APP_URL', async () => {
    const { appUrl } = await loadEmail(emailEnv);

    expect(appUrl('/reset-password?token=abc')).toBe('https://planner.example.com/reset-password?token=abc');
  });

  it('refuses a path that could point to another host', async () => {
    const { appUrl } = await loadEmail(emailEnv);

    expect(() => appUrl('//attacker.example/reset')).toThrow();
    expect(() => appUrl('/\\attacker.example/reset')).toThrow();
    expect(() => appUrl('https://attacker.example/reset')).toThrow();
  });
});
