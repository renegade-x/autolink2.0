import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/** Noon in Karachi on Thu 10 Dec 2026. */
export const FIXED_NOW = '2026-12-10T07:00:00.000Z';
export const TODAY = '2026-12-10';

/** Freezes Date for every test in the surrounding describe. */
export function useFixedNow(iso = FIXED_NOW) {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(iso));
  });
  afterEach(() => {
    vi.useRealTimers();
  });
}

/** @returns {{ path: string, message: string }[]} */
export function issuesOf(schema, input) {
  const result = schema.safeParse(input);
  if (result.success) return [];
  return result.error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));
}

/** Asserts the input parses and returns the output. */
export function expectValid(schema, input) {
  const result = schema.safeParse(input);
  expect(result.success ? [] : result.error.issues).toEqual([]);
  return result.data;
}

/** Asserts there is an issue at `path` and returns its message. */
export function expectInvalidAt(schema, input, path) {
  const issues = issuesOf(schema, input);
  expect(issues.map((issue) => issue.path)).toContain(path);
  return issues.find((issue) => issue.path === path).message;
}

/**
 * Generates min/max boundary tests for a whole-number field.
 * @param {import('zod').ZodType} schema
 * @param {object} base a valid input
 * @param {string} field
 * @param {{ min: number, max: number }} limits
 */
export function itChecksIntBoundaries(schema, base, field, { min, max }) {
  it.each([
    [min, true],
    [max, true],
    [min - 1, false],
    [max + 1, false],
    [min + 0.5, false],
  ])(`${field} = %s → valid: %s`, (value, valid) => {
    const result = schema.safeParse({ ...base, [field]: value });
    expect(result.success).toBe(valid);
    if (!valid) expect(result.error.issues[0].path).toEqual([field]);
  });
}

/**
 * Generates length boundary tests for a trimmed text field.
 * @param {import('zod').ZodType} schema
 * @param {object} base
 * @param {string} field
 * @param {{ min: number, max: number }} limits
 */
export function itChecksTextLength(schema, base, field, { min, max }) {
  it.each([
    [min, true],
    [max, true],
    [min - 1, false],
    [max + 1, false],
  ])(`${field} with %s characters → valid: %s`, (length, valid) => {
    const result = schema.safeParse({ ...base, [field]: 'a'.repeat(length) });
    expect(result.success).toBe(valid);
  });

  it(`${field} is trimmed before its length is checked`, () => {
    // min - 1 real characters padded with spaces: long enough raw, too short trimmed.
    const padded = ` ${'a'.repeat(min - 1)} `;
    expect(schema.safeParse({ ...base, [field]: padded }).success).toBe(false);
  });
}
