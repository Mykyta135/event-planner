import SearchOffIcon from '@mui/icons-material/SearchOff';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import type { Metadata } from 'next';
import { MessageCard } from '@/components/message-card';

export const metadata: Metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <Container component="main" maxWidth="sm" sx={{ py: { xs: 4, md: 8 } }}>
      <MessageCard
        icon={SearchOffIcon}
        title="Page not found"
        hint="The link may be old or mistyped."
        action={
          <Button variant="contained" href="/calendar">
            Go to the calendar
          </Button>
        }
      />
    </Container>
  );
}
