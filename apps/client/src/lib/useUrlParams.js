import { useSearchParams } from 'react-router';

/**
 * The URL's search params plus an updater that merges values and drops empty ones,
 * so filters and pages survive reloads and the back button.
 * @returns {[URLSearchParams, (next: Record<string, string | number | null | undefined>) => void]}
 */
export function useUrlParams() {
  const [params, setParams] = useSearchParams();
  const update = (next) =>
    setParams((current) => {
      const merged = new URLSearchParams(current);
      Object.entries(next).forEach(([key, value]) =>
        value ? merged.set(key, String(value)) : merged.delete(key),
      );
      return merged;
    });
  return [params, update];
}

/** A positive page number from the URL (1 when missing or invalid). @param {string | null} value */
export const pageFromParam = (value) => Math.max(1, Number.parseInt(value ?? '1', 10) || 1);
