'use client';

import { outlinedInputClasses } from '@mui/material/OutlinedInput';
import { createTheme, type Theme } from '@mui/material/styles';
import { toggleButtonClasses } from '@mui/material/ToggleButton';
import NextLink from 'next/link';

// Motion only for people who haven't asked to reduce it; the colour change alone still shows the state.
const WITH_MOTION = '@media (prefers-reduced-motion: no-preference)';

/** Light green fills: `wash` for hover, `tint` for selected and focus rings. */
const wash = (theme: Theme) => theme.alpha(theme.palette.primary.main, 0.06);
const tint = (theme: Theme) => theme.alpha(theme.palette.primary.main, 0.14);

/**
 * A pressable key: a darker 2px base that lifts on hover and disappears when pressed.
 * `pressed` is the colour the button takes while held down.
 */
function pressableKey(theme: Theme, color: 'primary' | 'error') {
  const { main, dark } = theme.palette[color];
  const pressed = theme.darken(dark, 0.2);
  return {
    boxShadow: `inset 0 -2px 0 ${pressed}`,
    '&:hover': {
      backgroundColor: dark,
      boxShadow: `inset 0 -2px 0 ${pressed}, 0 4px 10px -4px ${theme.alpha(main, 0.55)}`,
    },
    '&:active': { backgroundColor: pressed, boxShadow: 'none' },
    [WITH_MOTION]: {
      '&:hover': { transform: 'translateY(-1px)' },
      '&:active': { transform: 'translateY(1px)' },
    },
  };
}

// The one place colours are defined. Green is for actions, today and focus; ink is for text. Event
// importance is the only other colour: a highlighter stroke (`marker`) on important and critical events.
export const theme = createTheme({
  cssVariables: true,
  palette: {
    primary: { main: '#1f6b57', dark: '#195a49', contrastText: '#ffffff' },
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
    h5: {
      fontWeight: 800,
      letterSpacing: '-0.03em',
      fontSize: 'clamp(1.625rem, 1.25rem + 1.2vw, 2.125rem)',
    },
    h6: { fontWeight: 700, letterSpacing: '-0.01em' },
    button: { textTransform: 'none', fontWeight: 650 },
  },
  components: {
    MuiButtonBase: {
      // A crisp outline replaces Material's ripple; the client-side navigation is set here because
      // server components can't pass the NextLink function to MUI's client components as a prop.
      defaultProps: { disableRipple: true, LinkComponent: NextLink },
      styleOverrides: {
        root: ({ theme }) => ({
          '&.Mui-focusVisible': { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
        }),
      },
    },
    MuiLink: { defaultProps: { component: NextLink } },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: ({ theme }) => ({
          transition: theme.transitions.create(['background-color', 'box-shadow', 'color', 'transform'], {
            duration: theme.transitions.duration.shortest,
          }),
        }),
      },
      variants: [
        {
          props: { variant: 'contained', color: 'primary' },
          style: ({ theme }) => pressableKey(theme, 'primary'),
        },
        {
          props: { variant: 'contained', color: 'error' },
          style: ({ theme }) => pressableKey(theme, 'error'),
        },
        {
          props: { variant: 'outlined' },
          style: ({ theme }) => ({
            borderColor: theme.alpha(theme.palette.text.primary, 0.2),
            '&:hover': {
              borderColor: theme.palette.primary.main,
              color: theme.palette.primary.main,
              backgroundColor: wash(theme),
            },
            '&:active': { backgroundColor: tint(theme) },
          }),
        },
      ],
    },
    MuiIconButton: {
      styleOverrides: {
        root: ({ theme }) => ({
          '&:hover': { backgroundColor: tint(theme), color: theme.palette.primary.main },
        }),
      },
    },
    // Segmented control: a sunken track, and the selected segment is a raised card.
    MuiToggleButtonGroup: {
      styleOverrides: {
        root: ({ theme }) => ({
          gap: 2,
          padding: 3,
          borderRadius: 11,
          backgroundColor: theme.alpha(theme.palette.text.primary, 0.06),
        }),
        grouped: { border: 0, borderRadius: 8 },
        firstButton: { borderRadius: 8 },
        middleButton: { borderRadius: 8, marginLeft: 0 },
        lastButton: { borderRadius: 8, marginLeft: 0 },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: ({ theme }) => ({
          border: 0,
          fontWeight: 600,
          color: theme.palette.text.secondary,
          '&:hover': {
            color: theme.palette.text.primary,
            backgroundColor: theme.alpha(theme.palette.background.paper, 0.6),
          },
          [`&.${toggleButtonClasses.selected}, &.${toggleButtonClasses.selected}:hover`]: {
            color: theme.palette.text.primary,
            backgroundColor: theme.palette.background.paper,
            boxShadow: `0 1px 2px ${theme.alpha(theme.palette.text.primary, 0.12)}`,
          },
        }),
      },
      // Selected importance levels take their marker colour, the same one the events are drawn with.
      variants: [
        {
          props: { color: 'warning' },
          style: ({ theme }) => ({
            [`&.${toggleButtonClasses.selected}, &.${toggleButtonClasses.selected}:hover`]: {
              backgroundColor: theme.palette.marker.important,
            },
          }),
        },
        {
          props: { color: 'error' },
          style: ({ theme }) => ({
            [`&.${toggleButtonClasses.selected}, &.${toggleButtonClasses.selected}:hover`]: {
              backgroundColor: theme.palette.marker.critical,
            },
          }),
        },
      ],
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: ({ theme }) => ({
          backgroundColor: theme.palette.background.paper,
          transition: theme.transitions.create('box-shadow', {
            duration: theme.transitions.duration.shortest,
          }),
          [`& .${outlinedInputClasses.notchedOutline}`]: {
            borderColor: theme.alpha(theme.palette.text.primary, 0.2),
          },
          [`&:hover .${outlinedInputClasses.notchedOutline}`]: { borderColor: theme.palette.text.secondary },
          [`&.${outlinedInputClasses.focused}:not(.${outlinedInputClasses.error})`]: {
            boxShadow: `0 0 0 4px ${tint(theme)}`,
          },
        }),
      },
    },
    // Clickable rows: a green wash and a rail on the leading edge.
    MuiListItemButton: {
      styleOverrides: {
        root: ({ theme }) => ({
          '&:hover': {
            backgroundColor: wash(theme),
            boxShadow: `inset 3px 0 ${theme.palette.primary.main}`,
          },
        }),
      },
    },
    MuiTabs: {
      styleOverrides: { indicator: { height: 3, borderRadius: '3px 3px 0 0' } },
    },
    MuiTab: {
      styleOverrides: {
        root: ({ theme }) => ({
          fontWeight: 600,
          color: theme.palette.text.secondary,
          borderRadius: '8px 8px 0 0',
          '&:hover': { color: theme.palette.text.primary, backgroundColor: wash(theme) },
          '&.Mui-selected': { color: theme.palette.text.primary },
        }),
      },
    },
    MuiAppBar: {
      defaultProps: { elevation: 0, color: 'inherit' },
      styleOverrides: {
        root: ({ theme }) => ({ borderBottom: `1px solid ${theme.palette.divider}` }),
      },
    },
  },
});
