import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

/**
 * After a page change, moves focus to the page's `<main id="main">` so keyboard and
 * screen-reader users start at the new content instead of being dropped on `<body>`
 * when the link they used unmounts. Query-string changes (filters, tabs) keep focus
 * where it is; the first load leaves focus to the browser.
 */
export function RouteFocus() {
  const { pathname } = useLocation();
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    document.getElementById('main')?.focus({ preventScroll: true });
  }, [pathname]);
  return null;
}
