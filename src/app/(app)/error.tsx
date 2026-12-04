'use client';

import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineOutlined';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import type { ErrorInfo } from 'next/error';
import { MessageCard } from '@/components/message-card';

/** A page that failed to load or render. The app bar stays, so the other view is still reachable. */
export default function AppError({ retry }: ErrorInfo) {
  return (
    <Container maxWidth="sm" sx={{ py: { xs: 2, md: 4 } }}>
      <MessageCard
        icon={ErrorOutlineIcon}
        title="Something went wrong"
        hint="Your events are safe. Check your connection and try again."
        action={
          <Button variant="contained" onClick={() => retry()}>
            Try again
          </Button>
        }
      />
    </Container>
  );
}
