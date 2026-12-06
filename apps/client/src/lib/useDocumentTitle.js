import { useEffect } from 'react';

export const APP_NAME = 'AutoLink';

/** `<Page> · AutoLink`, or just the app name (DESIGN_SYSTEM 10). */
export const formatTitle = (page) => (page ? `${page} · ${APP_NAME}` : APP_NAME);

/** Sets document.title for the current page. @param {string} [page] */
export function useDocumentTitle(page) {
  useEffect(() => {
    document.title = formatTitle(page);
  }, [page]);
}
