/**
 * Form value helpers for react-hook-form with the shared zod schemas.
 */

/**
 * '' (an empty number input) becomes undefined so the schema reports "Enter …";
 * anything else becomes a number, and the schema checks it is a whole number in range.
 * @param {unknown} value
 */
export const toNumberOrUndefined = (value) =>
  value === '' || value === null || value === undefined ? undefined : Number(value);

/** register() options for a whole-number input. */
export const numberField = Object.freeze({ setValueAs: toNumberOrUndefined });

/**
 * Only the fields the user changed, for a PATCH.
 * @param {Record<string, any>} values parsed form values
 * @param {Partial<Record<string, boolean>>} dirtyFields from formState
 */
export function changedValues(values, dirtyFields) {
  return Object.fromEntries(Object.keys(dirtyFields).map((key) => [key, values[key]]));
}
