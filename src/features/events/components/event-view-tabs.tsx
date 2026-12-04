'use client';

import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import { usePathname } from 'next/navigation';
import { useQueryStates } from 'nuqs';
import { eventFilterParsers, serializeEventFilters } from '@/features/events/search-params';

const VIEWS = [
  { label: 'Calendar', path: '/calendar' },
  { label: 'List', path: '/events' },
] as const;

// MUI's Toolbar heights at these breakpoints.
const TOOLBAR_HEIGHT = { xs: 56, sm: 64 };

/** Switches between the calendar and the list, carrying the current search and filters along. */
export function EventViewTabs() {
  const pathname = usePathname();
  const [filters] = useQueryStates(eventFilterParsers);
  const activeView = VIEWS.find(({ path }) => pathname.startsWith(path));

  return (
    // As tall as the toolbar, so the indicator sits on the app bar's bottom border.
    <Tabs
      value={activeView?.path ?? false}
      aria-label="Event views"
      sx={{ minHeight: TOOLBAR_HEIGHT, '& .MuiTab-root': { minHeight: TOOLBAR_HEIGHT } }}
    >
      {VIEWS.map(({ label, path }) => (
        <Tab
          key={path}
          label={label}
          value={path}
          href={serializeEventFilters(path, filters)}
          sx={{ minWidth: { xs: 72, sm: 90 } }}
        />
      ))}
    </Tabs>
  );
}
