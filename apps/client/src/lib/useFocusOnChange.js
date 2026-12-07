import { useEffect, useRef } from 'react';

/**
 * Focuses the returned element whenever `value` changes after the first render. For
 * in-page steps that replace the control the user just pressed, so keyboard and
 * screen-reader users are not dropped on `<body>`. Give the element `tabIndex={-1}`.
 * @template {HTMLElement} T
 * @param {unknown} value
 * @returns {import('react').RefObject<T | null>}
 */
export function useFocusOnChange(value) {
  const ref = useRef(null);
  const previous = useRef(value);
  useEffect(() => {
    if (previous.current === value) return;
    previous.current = value;
    ref.current?.focus({ preventScroll: true });
  }, [value]);
  return ref;
}
