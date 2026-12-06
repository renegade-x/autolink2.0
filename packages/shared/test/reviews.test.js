import { describe, expect, it } from 'vitest';

import {
  REVIEW_ASPECTS,
  REVIEW_STATES,
  reviewDeadline,
  reviewerName,
  reviewState,
} from '../src/reviews.js';

const COMPLETED_AT = '2026-11-01T10:00:00.000Z';

describe('reviewDeadline', () => {
  it('is 30 days after completion, to the millisecond', () => {
    expect(reviewDeadline(COMPLETED_AT).toISOString()).toBe('2026-12-01T10:00:00.000Z');
  });
});

describe('reviewState', () => {
  const completed = { status: 'completed', completedAt: COMPLETED_AT, review: null };

  it.each(['pending', 'confirmed', 'active', 'declined', 'cancelled', 'expired'])(
    'is not completed for a %s booking',
    (status) => {
      expect(reviewState({ status, completedAt: null })).toBe(REVIEW_STATES.NOT_COMPLETED);
    },
  );

  it('is open on the last instant of the window', () => {
    expect(reviewState(completed, new Date('2026-12-01T10:00:00.000Z'))).toBe(REVIEW_STATES.OPEN);
  });

  it('is closed one millisecond later', () => {
    expect(reviewState(completed, new Date('2026-12-01T10:00:00.001Z'))).toBe(REVIEW_STATES.CLOSED);
  });

  it('is reviewed once a review exists, even after the window', () => {
    expect(reviewState({ ...completed, review: { id: 'r1' } }, new Date('2027-06-01'))).toBe(
      REVIEW_STATES.REVIEWED,
    );
  });

  it('needs a completion time', () => {
    expect(reviewState({ status: 'completed', completedAt: null })).toBe(
      REVIEW_STATES.NOT_COMPLETED,
    );
  });
});

describe('reviewerName', () => {
  it.each([
    ['Ayesha Malik', 'Ayesha M.'],
    ['  Muhammad Hassan khan ', 'Muhammad K.'],
    ['Bilal', 'Bilal'],
  ])('%s → %s', (full, shown) => {
    expect(reviewerName(full)).toBe(shown);
  });
});

it('lists the four aspects in display order', () => {
  expect(REVIEW_ASPECTS.map((a) => a.key)).toEqual([
    'cleanliness',
    'condition',
    'communication',
    'value',
  ]);
});
