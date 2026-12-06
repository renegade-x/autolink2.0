/**
 * The cars ticked for comparison (PRD 5.12: up to 3). Kept in sessionStorage so
 * the picks survive moving between results pages and car pages in this tab; the
 * comparison itself lives in the /compare?ids= URL, which is what gets shared.
 */
import { LIMITS } from '@autolink/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export const COMPARE_STORAGE_KEY = 'autolink.compare';
export const COMPARE_MAX = LIMITS.COMPARE.max;
export const COMPARE_MIN = LIMITS.COMPARE.min;

/** @typedef {{ id: string, title: string, coverUrl: string | null }} ComparePick */

function readStored() {
  try {
    const stored = JSON.parse(window.sessionStorage.getItem(COMPARE_STORAGE_KEY) ?? '[]');
    return Array.isArray(stored) ? stored.slice(0, COMPARE_MAX) : [];
  } catch {
    // Blocked or corrupt storage: start with no picks.
    return [];
  }
}

const CompareContext = createContext(null);

/** Provides { picks, isPicked, toggle, remove, clear, limitReached }. */
export function CompareProvider({ children }) {
  const [picks, setPicks] = useState(readStored);
  const [limitReached, setLimitReached] = useState(false);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify(picks));
    } catch {
      // Storage can be blocked (privacy mode); picks then last for this page only.
    }
  }, [picks]);

  /** Adds or removes a pick; at the limit, nothing is added and the tray says why. */
  const toggle = useCallback(
    /** @param {ComparePick} pick */
    (pick) => {
      setPicks((current) => {
        if (current.some((p) => p.id === pick.id)) {
          setLimitReached(false);
          return current.filter((p) => p.id !== pick.id);
        }
        if (current.length >= COMPARE_MAX) {
          setLimitReached(true);
          return current;
        }
        return [...current, pick];
      });
    },
    [],
  );

  const remove = useCallback((id) => {
    setLimitReached(false);
    setPicks((current) => current.filter((p) => p.id !== id));
  }, []);

  const clear = useCallback(() => {
    setLimitReached(false);
    setPicks([]);
  }, []);

  const value = useMemo(
    () => ({
      picks,
      isPicked: (id) => picks.some((p) => p.id === id),
      toggle,
      remove,
      clear,
      limitReached,
    }),
    [picks, toggle, remove, clear, limitReached],
  );
  return <CompareContext.Provider value={value}>{children}</CompareContext.Provider>;
}

export function useCompare() {
  const context = useContext(CompareContext);
  if (!context) throw new Error('useCompare must be used inside <CompareProvider>.');
  return context;
}

/** The /compare link for a list of car ids. @param {string[]} ids */
export const compareHref = (ids) => `/compare?ids=${ids.join(',')}`;
