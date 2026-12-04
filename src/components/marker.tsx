import Box from '@mui/material/Box';
import type { Palette } from '@mui/material/styles';
import type { ReactNode } from 'react';

type MarkerProps = { color: keyof Palette['marker']; children: ReactNode };

/** Text drawn over with a highlighter stroke. Plain styles, so server components can use it too. */
export function Marker({ color, children }: MarkerProps) {
  const ink = `var(--mui-palette-marker-${color})`;
  return (
    <Box
      component="mark"
      sx={{
        color: 'inherit',
        // A flat stroke over the lower part of the line, overshooting the text a little like a real pen.
        background: `linear-gradient(${ink}, ${ink}) 0 80% / 100% 68% no-repeat`,
        px: '3px',
        mx: '-3px',
        borderRadius: '2px 6px 3px 7px',
        boxDecorationBreak: 'clone',
      }}
    >
      {children}
    </Box>
  );
}
