import { errorMessage, isApiError } from './api.js';

/**
 * Puts a 422's field details onto react-hook-form fields (CLAUDE.md 6) and returns
 * the message to show above the form, or null when every problem has a field.
 * @param {unknown} error
 * @param {(name: string, error: { type: string, message: string }, options?: object) => void} setError
 * @param {string[]} fieldNames fields the form actually has
 */
export function applyServerErrors(error, setError, fieldNames) {
  if (!isApiError(error) || error.status !== 422 || !Array.isArray(error.details)) {
    return errorMessage(error);
  }
  const unmatched = [];
  let focused = false;
  for (const { path, message } of error.details) {
    if (fieldNames.includes(path)) {
      setError(path, { type: 'server', message }, { shouldFocus: !focused });
      focused = true;
    } else {
      unmatched.push(message);
    }
  }
  return unmatched.length > 0 ? unmatched.join(' ') : null;
}

/**
 * One message for an error whose 422 details have no form fields to land on, such as
 * publish blockers: the summary followed by each problem.
 * @param {unknown} error
 */
export function messageWithDetails(error) {
  if (isApiError(error) && error.status === 422 && error.details?.length) {
    return `${error.message} ${error.details.map((detail) => detail.message).join(' ')}`;
  }
  return errorMessage(error);
}
