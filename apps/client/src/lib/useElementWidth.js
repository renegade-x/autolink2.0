import { useEffect, useRef, useState } from 'react';

/**
 * The rendered width of an element, kept current with ResizeObserver.
 * Returns `fallback` until it is measured (and in test environments without layout).
 * @param {number} fallback
 * @returns {[import('react').RefObject<any>, number]}
 */
export function useElementWidth(fallback) {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width > 0 ? width : fallback];
}
