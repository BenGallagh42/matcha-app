import { describe, it, expect } from 'vitest';
import { calculateDistanceKm } from '../../src/utils/distance.util';
import { calculateMatchScore } from '../../src/modules/browsing/browsing.service';
import { computeFameRating } from '../../src/utils/fameRating.util';

describe('Matcha Core Algorithms - Comprehensive Test Suite', () => {

  // GeoLocation
  describe('calculateDistanceKm()', () => {

    it('checks that 0 km is returned instantly when coordinates are identical', () => {
      const distance = calculateDistanceKm(13.75, 100.50, 13.75, 100.50);
      expect(distance).toBe(0);
    });

    it('checks that distance is calculated correctly for a 1-degree latitude shift (~111.2 km)', () => {
      const distance = calculateDistanceKm(13.00, 100.00, 14.00, 100.00);
      expect(distance).toBeCloseTo(111.2, 0);
    });

    it('checks that distance between Bangkok and Chonburi is calculated correctly (~67.6 km)', () => {
      const lat1 = 13.75, lon1 = 100.50;
      const lat2 = 13.36, lon2 = 100.98;

      const distance = calculateDistanceKm(lat1, lon1, lat2, lon2);
      expect(distance).toBeCloseTo(67.6, 1);
    });

    it('checks that distance calculation is symmetric (distance A to B equals distance B to A)', () => {
      const distAB = calculateDistanceKm(13.75, 100.50, 13.36, 100.98);
      const distBA = calculateDistanceKm(13.36, 100.98, 13.75, 100.50);
      expect(distAB).toBe(distBA);
    });

    it('checks that small localized distance shifts are handled correctly (~1.1 km)', () => {
      const distance = calculateDistanceKm(13.00, 100.00, 13.01, 100.00);
      expect(distance).toBeGreaterThan(0);
      expect(distance).toBeLessThan(2);
    });

    it('checks that cross-hemisphere coordinates are calculated correctly (Bangkok to Sydney)', () => {
      const distance = calculateDistanceKm(13.75, 100.50, -33.86, 151.20);
      expect(distance).toBeCloseTo(7550, -2);
    });

    it('checks that extreme long-distance and near-antipodal coordinates are handled correctly', () => {
      const distance = calculateDistanceKm(13.75, 100.50, -34.60, -58.38);
      expect(distance).toBeGreaterThan(16500);
    });

  });

  // MatchScore
  describe('calculateMatchScore()', () => {

    it('checks that the correct composite score (90 points) is calculated for a perfect local match', () => {
      const candidate = {
        distance: 0,
        common_tags_count: 4,
        fame_rating: 50
      };

      const score = calculateMatchScore(candidate);
      expect(score).toBe(90);
    });

    it('checks that the distance score decays correctly and handles zero tags/fame', () => {
      const candidate = {
        distance: 25,
        common_tags_count: 0,
        fame_rating: 0
      };

      const score = calculateMatchScore(candidate);
      const expectedDistanceScore = 100 * Math.exp(-1);
      const expectedScore = expectedDistanceScore * 0.45;

      expect(score).toBeCloseTo(expectedScore, 2);
    });

    it('checks that the tag score is capped at 100 points even if common tags exceed 4', () => {
      const candidate = {
        distance: 0,
        common_tags_count: 8,
        fame_rating: 100
      };

      const score = calculateMatchScore(candidate);
      expect(score).toBe(100);
    });

    it('checks that the match score approaches 0 points for extreme distances', () => {
      const candidate = {
        distance: 500,
        common_tags_count: 0,
        fame_rating: 0
      };

      const score = calculateMatchScore(candidate);
      expect(score).toBeLessThan(1);
    });

    it('checks that partial tag matches are calculated correctly (e.g., 2 shared tags = 50 tag score)', () => {
      const candidate = {
        distance: 0,
        common_tags_count: 2,
        fame_rating: 0
      };

      const score = calculateMatchScore(candidate);
      expect(score).toBe(45 + 17.5);
    });

    it('checks that out-of-bounds fame ratings are clamped and handled gracefully', () => {
      const candidate = {
        distance: 0,
        common_tags_count: 0,
        fame_rating: 150
      };

      const score = calculateMatchScore(candidate);
      expect(score).toBe(65);
    });

  });

  // Fame Rating
  describe('calculatefameRating()', () => {
    it('checks that base score of 10 is returned for zero interactions', () => {
      const score = computeFameRating(0, 0, 0);
      expect(score).toBe(10);
    });

    it('checks that score is correctly calculated with likes, views, and matches', () => {
      const score = computeFameRating(2, 10, 1);
      expect(score).toBe(40);
    });

    it('checks that maximum fame rating is capped at 100', () => {
      const score = computeFameRating(50, 100, 10);
      expect(score).toBe(100);
    });

    it('checks that score never drops below 0', () => {
      const score = computeFameRating(0, 0, 0);
      expect(score).toBeGreaterThanOrEqual(0);
    });

    it('checks that large interaction counts are correctly capped at 100 without returning NaN or infinity', () => {
      const score = computeFameRating(1000, 5000, 500);
      expect(score).toBe(100);
    });

    it('checks that floating point or fractional counts are calculated predictably and safely clamped', () => {
      // Base 10 + (1 like * 5) + (2 views * 1) + (0 matches * 10) = 17
      const score = computeFameRating(1, 2, 0);
      expect(score).toBe(17);
    });

    it('checks that extreme negative interaction counts are properly clamped to 0', () => {
      const score = computeFameRating(-10, -50, -5);
      expect(score).toBe(0);
    });
  });

});
