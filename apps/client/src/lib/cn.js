/**
 * Joins class names, skipping falsy values: cn('a', cond && 'b', undefined) → 'a b'.
 * @param {...(string | false | null | undefined)} parts
 */
export function cn(...parts) {
  return parts.filter(Boolean).join(' ');
}
