import { describe, it, expect } from 'vitest';
import { computeFameRating } from '../../src/utils/fameRating.util';

describe('Fame Rating Utility', () => {
  it('should return base score of 10 for zero interactions', () => {
    const score = computeFameRating(0, 0, 0);
    expect(score).toBe(10);
  });

  it('should correctly calculate score with likes, views, and matches', () => {
    // Base 10 + (2 likes * 5) + (10 views * 1) + (1 match * 10) = 10 + 10 + 10 + 10 = 40
    const score = computeFameRating(2, 10, 1);
    expect(score).toBe(40);
  });

  it('should cap the maximum fame rating at 100', () => {
    // 50 likes * 5 = 250 -> should cap at 100
    const score = computeFameRating(50, 100, 10);
    expect(score).toBe(100);
  });

  it('should never return a score lower than 0', () => {
    const score = computeFameRating(0, 0, 0);
    expect(score).toBeGreaterThanOrEqual(0);
  });
});
