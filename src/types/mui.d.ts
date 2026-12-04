import '@mui/material/styles';

type MarkerPalette = { important: string; critical: string };

declare module '@mui/material/styles' {
  // Highlighter colours for important and critical events.
  interface Palette {
    marker: MarkerPalette;
  }
  interface PaletteOptions {
    marker?: MarkerPalette;
  }
}
