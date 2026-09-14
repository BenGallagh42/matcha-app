import { describe, it, expect, vi, beforeEach } from 'vitest';
import pool from '../../src/config/db';
import {
  getBrowsingCandidates,
  searchBrowsingCandidates,
  calculateMatchScore,
  isProfileComplete,
} from '../../src/modules/browsing/browsing.service';
import { computeFameRating } from '../../src/utils/fameRating.util';
import { Request, Response } from 'express';
import { getTagsHandler } from '../../src/routes/tags.routes';

vi.mock('../../src/config/db', () => ({
  default: {
    query: vi.fn(),
  },
}));

describe('Browsing & Discovery Domain', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Matching Algorithm Scoring', () => {
    it('checks that a higher match score is calculated for a user with shared tags over pure proximity', () => {
      const candidateA = { distance: 2, common_tags_count: 4, fame_rating: 50 };
      const candidateB = { distance: 0.2, common_tags_count: 0, fame_rating: 10 };
      expect(calculateMatchScore(candidateA)).toBeGreaterThan(calculateMatchScore(candidateB));
    });
  });

  describe('Fame Rating Utility', () => {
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
  });

  describe('Profile Completeness Gate', () => {
    it('checks that false is returned if user profile does not exist', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);
      const complete = await isProfileComplete(1);
      expect(complete).toBe(false);
    });

    it('checks that false is returned if bio, gender, or orientation are missing', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: null, sexual_preference: 'bisexual', biography: 'Hello world', latitude: 13.75, longitude: 100.5, avatar_count: '1' }],
      } as any);
      const complete = await isProfileComplete(1);
      expect(complete).toBe(false);
    });

    it('checks that false is returned if location coordinates are missing', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'male', sexual_preference: 'bisexual', biography: 'Hello world', latitude: null, longitude: null, avatar_count: '1' }],
      } as any);
      const complete = await isProfileComplete(1);
      expect(complete).toBe(false);
    });

    it('checks that false is returned if avatar count is zero', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'male', sexual_preference: 'bisexual', biography: 'Hello world', latitude: 13.75, longitude: 100.5, avatar_count: '0' }],
      } as any);
      const complete = await isProfileComplete(1);
      expect(complete).toBe(false);
    });

    it('checks that true is returned when all profile fields and avatar are present', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'male', sexual_preference: 'bisexual', biography: 'Coding student', latitude: 13.7563, longitude: 100.5018, avatar_count: '1' }],
      } as any);
      const complete = await isProfileComplete(1);
      expect(complete).toBe(true);
    });
  });

  describe('Candidates & Search Retrieval', () => {
    it('checks that an error is thrown if the user profile is incomplete', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);
      await expect(getBrowsingCandidates(1)).rejects.toThrow('Profile incomplete');
    });

    it('checks that candidates are fetched and distances calculated accurately', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'female', sexual_preference: 'male', biography: 'Bio', latitude: 13.7563, longitude: 100.5018, fame_rating: 20, avatar_count: '1' }],
      } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'female', sexual_preference: 'male', latitude: 13.7563, longitude: 100.5018, fame_rating: 20 }],
      } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ id: 2, username: 'bob', first_name: 'Bob', last_name: 'Smith', is_online: true, gender: 'male', sexual_preference: 'female', biography: 'Bob bio', fame_rating: 30, latitude: 13.7367, longitude: 100.5231, birthdate: '1995-05-15', age: 31, avatar_url: 'http://example.com/bob.jpg', tags: ['coding', 'sports'], common_tags_count: 2 }],
      } as any);

      const candidates = await getBrowsingCandidates(1);
      expect(candidates).toHaveLength(1);
      expect(candidates[0].username).toBe('bob');
      expect(candidates[0]).not.toHaveProperty('latitude');
      expect(candidates[0]).not.toHaveProperty('longitude');
      expect(candidates[0].distance).toBeGreaterThan(0);
      expect(candidates[0].common_tags_count).toBe(2);
      expect(candidates[0].matchScore).toBeGreaterThan(0);
    });

    it('checks that candidates are ranked by composite match score when sortBy is omitted', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'female', sexual_preference: 'male', biography: 'Bio', latitude: 13.7563, longitude: 100.5018, fame_rating: 50, avatar_count: '1' }],
      } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'female', sexual_preference: 'male', latitude: 13.7563, longitude: 100.5018, fame_rating: 50 }],
      } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [
          { id: 2, username: 'near_no_tags', first_name: 'Near', last_name: 'User', is_online: true, gender: 'male', sexual_preference: 'female', biography: 'Bio', fame_rating: 10, latitude: 13.7564, longitude: 100.5019, birthdate: '1995-01-01', age: 30, avatar_url: 'http://example.com/pic1.jpg', tags: ['music'], common_tags_count: 0 },
          { id: 3, username: 'far_many_tags', first_name: 'Far', last_name: 'User', is_online: true, gender: 'male', sexual_preference: 'female', biography: 'Bio', fame_rating: 80, latitude: 13.7700, longitude: 100.5100, birthdate: '1995-01-01', age: 30, avatar_url: 'http://example.com/pic2.jpg', tags: ['coding', 'music', 'art', 'gaming'], common_tags_count: 4 },
        ],
      } as any);

      const candidates = await getBrowsingCandidates(1, {});
      expect(candidates[0].username).toBe('far_many_tags');
      expect(candidates[1].username).toBe('near_no_tags');
    });

    it('checks that candidates are correctly sorted when an explicit sortBy filter is supplied', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'female', sexual_preference: 'male', biography: 'Bio', latitude: 13.7563, longitude: 100.5018, fame_rating: 20, avatar_count: '1' }],
      } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'female', sexual_preference: 'male', latitude: 13.7563, longitude: 100.5018, fame_rating: 20 }],
      } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [
          { id: 2, username: 'bob', age: 30, fame_rating: 50, common_tags_count: 1, latitude: 13.7563, longitude: 100.5018 },
          { id: 3, username: 'charlie', age: 22, fame_rating: 90, common_tags_count: 4, latitude: 13.7563, longitude: 100.5018 },
        ],
      } as any);

      const candidates = await getBrowsingCandidates(1, { sortBy: 'age', order: 'asc' });
      expect(candidates[0].username).toBe('charlie');
      expect(candidates[1].username).toBe('bob');
    });

    it('checks that search mode executes bypassing 2-way orientation restriction', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ gender: 'female', sexual_preference: 'male', biography: 'Bio', latitude: 13.7563, longitude: 100.5018, fame_rating: 20, avatar_count: '1' }] } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ gender: 'female', sexual_preference: 'male', latitude: 13.7563, longitude: 100.5018, fame_rating: 20 }] } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ id: 4, username: 'dave', age: 28, fame_rating: 40, common_tags_count: 0, latitude: 13.7563, longitude: 100.5018 }] } as any);

      const results = await searchBrowsingCandidates(1, { minAge: 20, maxAge: 35 });
      expect(results).toHaveLength(1);
      expect(results[0].username).toBe('dave');
    });
  });

  describe('Tags Route Handler', () => {
    it('checks that all available tags are returned sorted alphabetically', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ id: 1, name: 'art' }, { id: 2, name: 'coding' }, { id: 3, name: 'gaming' }],
      } as any);

      const mockReq = {} as Request;
      const mockRes = { json: vi.fn(), status: vi.fn().mockReturnThis() } as unknown as Response;

      await getTagsHandler(mockReq, mockRes);
      expect(pool.query).toHaveBeenCalledWith('SELECT id, name FROM tags ORDER BY name ASC');
      expect(mockRes.json).toHaveBeenCalledWith([{ id: 1, name: 'art' }, { id: 2, name: 'coding' }, { id: 3, name: 'gaming' }]);
    });

    it('checks that 500 status is returned when database query fails during tag fetch', async () => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(pool.query).mockRejectedValueOnce(new Error('DB Connection Error'));

      const mockReq = {} as Request;
      const mockRes = { json: vi.fn(), status: vi.fn().mockReturnThis() } as unknown as Response;

      await getTagsHandler(mockReq, mockRes);
      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Internal server error while fetching tags.' });
      spy.mockRestore();
    });
  });
});
