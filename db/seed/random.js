/**
 * Deterministic pseudo-random numbers (mulberry32) so every reset produces the
 * same ids, references and choices.
 */

import { REFERENCE_CODES } from '@autolink/shared';

const CODE_ALPHABET = REFERENCE_CODES.ALPHABET;

/**
 * @param {number} seed
 */
export function createRandom(seed) {
  let state = seed >>> 0;

  /** @returns {number} in [0, 1) */
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Whole number in [min, max]. */
  const int = (min, max) => min + Math.floor(next() * (max - min + 1));

  return {
    next,
    int,
    /** @template T @param {T[]} items @returns {T} */
    pick: (items) => items[int(0, items.length - 1)],
    /** @param {number} probability */
    chance: (probability) => next() < probability,
    /** Picks `count` distinct items. */
    sample(items, count) {
      const pool = [...items];
      const picked = [];
      while (picked.length < count && pool.length > 0) {
        picked.push(pool.splice(int(0, pool.length - 1), 1)[0]);
      }
      return picked;
    },
    /** RFC 4122 version 4 UUID from the seeded stream. */
    uuid() {
      const bytes = Array.from({ length: 16 }, () => int(0, 255));
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    },
    /** Upper-case code without look-alike characters (no I, O, 0, 1). */
    code: (length) =>
      Array.from({ length }, () => CODE_ALPHABET[int(0, CODE_ALPHABET.length - 1)]).join(''),
  };
}
