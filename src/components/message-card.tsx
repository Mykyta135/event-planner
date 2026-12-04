import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import type { SvgIconProps } from '@mui/material/SvgIcon';
import Typography from '@mui/material/Typography';
import type { ComponentType, ReactNode } from 'react';

type MessageCardProps = {
  icon: ComponentType<SvgIconProps>;
  title: string;
  hint: string;
  /** The way out: a button that creates, clears, retries or goes back. */
  action?: ReactNode;
};

/** What a screen shows instead of its content: nothing to list, a missing page, a failure. */
export function MessageCard({ icon: Icon, title, hint, action }: MessageCardProps) {
  return (
    <Paper variant="outlined" sx={{ py: 6, px: 3 }}>
      <Stack spacing={1} sx={{ alignItems: 'center', textAlign: 'center' }}>
        <Icon sx={{ fontSize: 40, color: 'text.disabled' }} />
        <Typography variant="h6" component="h2">
          {title}
        </Typography>
        <Typography color="text.secondary">{hint}</Typography>
        {action && <Stack sx={{ pt: 1 }}>{action}</Stack>}
      </Stack>
    </Paper>
  );
}
