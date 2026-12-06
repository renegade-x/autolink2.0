import { useSyncExternalStore } from 'react';

/**
 * Whether a CSS media query matches, kept in sync as the window changes.
 * @param {string} queryText e.g. '(min-width: 40rem)'
 */
export function useMediaQuery(queryText) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(queryText);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => window.matchMedia(queryText).matches,
    () => false,
  );
}
