'use client';

import { createTheme } from '@mui/material/styles';
import NextLink from 'next/link';

// The one place colours are defined. Importance levels reuse the semantic palette
// (normal → info, important → warning, critical → error), so every view reads the same tokens.
export const theme = createTheme({
  cssVariables: true,
  palette: {
    primary: { main: '#4f46e5' },
    info: { main: '#0284c7' },
    warning: { main: '#d97706' },
    error: { main: '#dc2626' },
    background: { default: '#f8fafc', paper: '#ffffff' },
    text: { primary: '#0f172a', secondary: '#475569' },
    divider: '#e2e8f0',
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: 'var(--font-inter), system-ui, sans-serif',
    h1: { fontWeight: 700, letterSpacing: '-0.02em' },
    h2: { fontWeight: 700, letterSpacing: '-0.02em' },
    h3: { fontWeight: 700, letterSpacing: '-0.01em' },
    h4: { fontWeight: 600 },
    h5: { fontWeight: 600 },
    h6: { fontWeight: 600 },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    MuiButton: { defaultProps: { disableElevation: true } },
    // Client-side navigation for every MUI link, and for buttons and tabs given an `href`. Set here
    // because server components can't pass the NextLink function to MUI's client components as a prop.
    MuiLink: { defaultProps: { component: NextLink } },
    MuiButtonBase: { defaultProps: { LinkComponent: NextLink } },
    MuiAppBar: {
      defaultProps: { elevation: 0, color: 'inherit' },
      styleOverrides: {
        root: ({ theme }) => ({ borderBottom: `1px solid ${theme.palette.divider}` }),
      },
    },
  },
});
