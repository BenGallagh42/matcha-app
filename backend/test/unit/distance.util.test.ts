import { describe, it, expect } from 'vitest';
import { calculateDistanceKm } from '../../src/utils/distance.util';

describe('Distance Utility (Haversine)', () => {
  it('should return 0 km for identical coordinates', () => {
    const dist = calculateDistanceKm(13.7563, 100.5018, 13.7563, 100.5018);
    expect(dist).toBe(0);
  });

  it('should accurately calculate distance between Bangkok and Chiang Mai (~580 km)', () => {
    const dist = calculateDistanceKm(13.7563, 100.5018, 18.7883, 98.9853);
    expect(dist).toBeGreaterThan(570);
    expect(dist).toBeLessThan(600);
  });
});
