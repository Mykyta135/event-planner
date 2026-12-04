'use client';

import { createTheme } from '@mui/material/styles';
import NextLink from 'next/link';

// The one place colours are defined. Colour means "needs attention": normal events stay plain ink,
// important and critical ones get a highlighter stroke (`marker`). Actions use ink, not a brand hue.
export const theme = createTheme({
  cssVariables: true,
  palette: {
    primary: { main: '#1c2421', contrastText: '#ffffff' },
    warning: { main: '#8a5a00' },
    error: { main: '#b42318' },
    marker: { important: '#ffe36e', critical: '#ffb3a1' },
    background: { default: '#f3f4f0', paper: '#ffffff' },
    text: { primary: '#1c2421', secondary: '#5d6661' },
    divider: '#e3e6e0',
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: 'var(--font-bricolage), system-ui, sans-serif',
    h1: { fontWeight: 800, letterSpacing: '-0.03em' },
    h2: { fontWeight: 800, letterSpacing: '-0.03em' },
    h3: { fontWeight: 800, letterSpacing: '-0.03em' },
    h4: { fontWeight: 800, letterSpacing: '-0.02em' },
    // Page titles: a clear jump above the 16px body, smaller on phones so the toolbar still fits.
    h5: { fontWeight: 800, letterSpacing: '-0.03em', fontSize: 'clamp(1.625rem, 1.25rem + 1.2vw, 2.125rem)' },
    h6: { fontWeight: 700, letterSpacing: '-0.01em' },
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
