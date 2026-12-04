'use client';

import ClearIcon from '@mui/icons-material/Clear';
import SearchIcon from '@mui/icons-material/Search';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import { debounce, useQueryStates } from 'nuqs';
import type { TransitionStartFunction } from 'react';
import { IMPORTANCE_DISPLAY, IMPORTANCE_LEVELS } from '@/features/events/importance';
import { SEARCH_QUERY_MAX_LENGTH } from '@/features/events/schemas';
import { eventFilterParsers, listSearchParams } from '@/features/events/search-params';
import type { Importance } from '@/generated/prisma/enums';

const SEARCH_DEBOUNCE_MS = 300;

type EventFiltersProps = {
  /** The view's transition, so it shows its own loading state while the server refilters. */
  startTransition: TransitionStartFunction;
};

/** Keyword search and importance toggles, kept in the URL so the other view and a reload keep them. */
export function EventFilters({ startTransition }: EventFiltersProps) {
  // `page` is listed only to reset it: new filters make the list's page number meaningless.
  // The calendar has no page, so clearing it there changes nothing.
  const [{ q, importance }, setFilters] = useQueryStates(
    { ...eventFilterParsers, page: listSearchParams.page },
    { shallow: false, history: 'replace', startTransition },
  );

  const search = (value: string) =>
    void setFilters(
      { q: value, page: null },
      // The field updates at once; the server is asked once typing pauses. Clearing applies at once.
      { limitUrlUpdates: value ? debounce(SEARCH_DEBOUNCE_MS) : undefined },
    );

  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 1.5, alignItems: { sm: 'center' } }}>
      <TextField
        size="small"
        placeholder="Search title or description"
        value={q}
        onChange={(event) => search(event.target.value)}
        sx={{ flexGrow: 1, maxWidth: { sm: 360 } }}
        slotProps={{
          htmlInput: { maxLength: SEARCH_QUERY_MAX_LENGTH, 'aria-label': 'Search events' },
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" />
              </InputAdornment>
            ),
            endAdornment: q && (
              <InputAdornment position="end">
                <IconButton aria-label="Clear search" size="small" edge="end" onClick={() => search('')}>
                  <ClearIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ),
          },
        }}
      />
      <ToggleButtonGroup
        size="small"
        aria-label="Filter by importance"
        value={importance}
        // Kept in level order, so the same selection always gives the same URL.
        onChange={(_, selected: Importance[]) =>
          void setFilters({
            importance: IMPORTANCE_LEVELS.filter((level) => selected.includes(level)),
            page: null,
          })
        }
        sx={{ '& .MuiToggleButton-root': { flexGrow: { xs: 1, sm: 0 }, px: 1.5 } }}
      >
        {IMPORTANCE_LEVELS.map((level) => (
          <ToggleButton key={level} value={level} color={IMPORTANCE_DISPLAY[level].color}>
            {IMPORTANCE_DISPLAY[level].label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </Stack>
  );
}
