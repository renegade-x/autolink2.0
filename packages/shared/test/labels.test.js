import { describe, expect, it } from 'vitest';

import { RULE_KEY_VALUES, VEHICLE_CATEGORIES } from '../src/constants.js';
import { CATEGORY_LABELS, optionsFrom, RULE_LABELS } from '../src/labels.js';

describe('labels', () => {
  it('name every category and rule', () => {
    expect(Object.keys(CATEGORY_LABELS)).toEqual([...VEHICLE_CATEGORIES]);
    expect(Object.keys(RULE_LABELS)).toEqual([...RULE_KEY_VALUES]);
  });

  it('optionsFrom keeps the order', () => {
    expect(optionsFrom(CATEGORY_LABELS).slice(0, 2)).toEqual([
      { value: 'suv', label: 'SUV' },
      { value: 'sedan', label: 'Sedan' },
    ]);
  });
});
