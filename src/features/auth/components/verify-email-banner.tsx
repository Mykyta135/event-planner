'use client';

import Alert, { type AlertColor } from '@mui/material/Alert';
import Button from '@mui/material/Button';
import { useState, useTransition } from 'react';
import { resendVerificationEmail } from '@/features/auth/actions';

type Notice = { severity: AlertColor; text: string };

export function VerifyEmailBanner({ email }: { email: string }) {
  const [isSending, startSending] = useTransition();
  const [notice, setNotice] = useState<Notice | null>(null);

  const resend = () =>
    startSending(async () => {
      const response = await resendVerificationEmail();
      setNotice(
        'error' in response
          ? { severity: 'error', text: response.error.message }
          : { severity: 'success', text: `A new link is on its way to ${email}.` },
      );
    });

  return (
    <Alert
      severity={notice?.severity ?? 'info'}
      sx={{ borderRadius: 0 }}
      action={
        <Button
          color="inherit"
          size="small"
          onClick={resend}
          loading={isSending}
          sx={{ whiteSpace: 'nowrap' }}
        >
          Resend link
        </Button>
      }
    >
      {notice?.text ?? `Verify ${email} with the link we emailed you.`}
    </Alert>
  );
}
