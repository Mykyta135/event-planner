import { useSyncExternalStore } from 'react';

const subscribeToNothing = () => () => {};

/**
 * False during the server render and hydration, true afterwards. Gates output that depends on the
 * browser's time zone or today's date, which the server can't know, so hydration never mismatches.
 */
export function useIsBrowser(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
}
