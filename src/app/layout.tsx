import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import { AppRouterCacheProvider } from '@mui/material-nextjs/v16-appRouter';
import type { Metadata } from 'next';
import { Bricolage_Grotesque } from 'next/font/google';
import { connection } from 'next/server';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { theme } from '@/theme';

// Variable font with an optical-size axis: titles get the tight display cut, body text the open one.
const bricolage = Bricolage_Grotesque({ subsets: ['latin'], axes: ['opsz'], variable: '--font-bricolage' });

export const metadata: Metadata = {
  title: { default: 'Event Planner', template: '%s · Event Planner' },
  description: 'Plan your events on a calendar or as a list.',
};

export default async function RootLayout({ children }: LayoutProps<'/'>) {
  // A page prerendered at build time has no request, so its scripts would carry no nonce and the
  // CSP would block them: every page renders per request.
  await connection();
  return (
    <html lang="en" className={bricolage.variable}>
      <body>
        <AppRouterCacheProvider>
          <ThemeProvider theme={theme}>
            <CssBaseline />
            <NuqsAdapter>{children}</NuqsAdapter>
          </ThemeProvider>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
