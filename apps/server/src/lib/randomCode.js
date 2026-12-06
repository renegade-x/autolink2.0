import { randomInt } from 'node:crypto';

import { REFERENCE_CODES } from '@autolink/shared';

/**
 * A random code from the reference alphabet (crypto-strength, so references
 * cannot be guessed from each other).
 * @param {number} length
 * @returns {string}
 */
export function randomCode(length) {
  const { ALPHABET } = REFERENCE_CODES;
  return Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
}
