import { describe, it, expect, vi, beforeEach } from 'vitest';
import pool from '../../src/config/db';
import { getBrowsingCandidates, searchBrowsingCandidates, queryIsProfileComplete, calculateMatchScore } from '../../src/modules/browsing/browsing.service';

vi.mock('../../src/config/db', () => ({
  default: {
    query: vi.fn(),
  },
}));

describe('Browsing & Discovery Domain', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Matching Algorithm Scoring (Integration check)', () => {
    it('checks that a higher match score is calculated for a user with shared tags over pure proximity', () => {
      const candidateA = { distance: 2, common_tags_count: 4, fame_rating: 50 };
      const candidateB = { distance: 0.2, common_tags_count: 0, fame_rating: 10 };
      expect(calculateMatchScore(candidateA)).toBeGreaterThan(calculateMatchScore(candidateB));
    });
  });

  describe('Profile Completeness Gate', () => {
    it('checks that false is returned if user profile does not exist', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);
      const complete = await queryIsProfileComplete(1);
      expect(complete).toBe(false);
    });

    it('checks that false is returned if bio, gender, or orientation are missing', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: null, sexual_preference: 'bisexual', biography: 'Hello world', latitude: 13.75, longitude: 100.5, avatar_count: '1' }],
      } as any);
      const complete = await queryIsProfileComplete(1);
      expect(complete).toBe(false);
    });

    it('checks that false is returned if location coordinates are missing', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'male', sexual_preference: 'bisexual', biography: 'Hello world', latitude: null, longitude: null, avatar_count: '1' }],
      } as any);
      const complete = await queryIsProfileComplete(1);
      expect(complete).toBe(false);
    });

    it('checks that false is returned if avatar count is zero', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'male', sexual_preference: 'bisexual', biography: 'Hello world', latitude: 13.75, longitude: 100.5, avatar_count: '0' }],
      } as any);
      const complete = await queryIsProfileComplete(1);
      expect(complete).toBe(false);
    });

    it('checks that true is returned when all profile fields and avatar are present', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'male', sexual_preference: 'bisexual', biography: 'Coding student', latitude: 13.7563, longitude: 100.5018, avatar_count: '1' }],
      } as any);
      const complete = await queryIsProfileComplete(1);
      expect(complete).toBe(true);
    });
  });

  describe('Candidates & Search Retrieval', () => {
    it('checks that an error is thrown if the user profile is incomplete', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);
      await expect(getBrowsingCandidates(1)).rejects.toThrow('Profile incomplete');
    });

    it('checks that candidates are fetched, distances calculated, and coordinates rounded to 3 decimals (Point 6)', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'female', sexual_preference: 'male', biography: 'Bio', latitude: 13.7563, longitude: 100.5018, fame_rating: 20, avatar_count: '1' }],
      } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'female', sexual_preference: 'male', latitude: 13.7563, longitude: 100.5018, fame_rating: 20 }],
      } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ id: 2, username: 'bob', first_name: 'Bob', last_name: 'Smith', is_online: true, gender: 'male', sexual_preference: 'female', biography: 'Bob bio', fame_rating: 30, latitude: 13.736789, longitude: 100.523123, birthdate: '1995-05-15', age: 31, avatar_url: 'http://example.com/bob.jpg', tags: ['coding', 'sports'], common_tags_count: 2 }],
      } as any);

      const result = await getBrowsingCandidates(1);
      expect(result.data).toHaveLength(1);
      expect(result.data[0].username).toBe('bob');
      expect(result.data[0].latitude).toBe(13.737); // Rounded to 3 decimals
      expect(result.data[0].longitude).toBe(100.523); // Rounded to 3 decimals
      expect(result.data[0].distance).toBeGreaterThan(0);
      expect(result.data[0].common_tags_count).toBe(2);
      expect(result.data[0].matchScore).toBeGreaterThan(0);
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

      const result = await getBrowsingCandidates(1, {});
      expect(result.data[0].username).toBe('far_many_tags');
      expect(result.data[1].username).toBe('near_no_tags');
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

      const result = await getBrowsingCandidates(1, { sortBy: 'age', order: 'asc' });
      expect(result.data[0].username).toBe('charlie');
      expect(result.data[1].username).toBe('bob');
    });

    it('checks that search mode executes bypassing 2-way orientation restriction', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ gender: 'female', sexual_preference: 'male', biography: 'Bio', latitude: 13.7563, longitude: 100.5018, fame_rating: 20, avatar_count: '1' }] } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ gender: 'female', sexual_preference: 'male', latitude: 13.7563, longitude: 100.5018, fame_rating: 20 }] } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ id: 4, username: 'dave', age: 28, fame_rating: 40, common_tags_count: 0, latitude: 13.7563, longitude: 100.5018 }] } as any);

      const results = await searchBrowsingCandidates(1, { minAge: 20, maxAge: 35 });
      expect(results.data).toHaveLength(1);
      expect(results.data[0].username).toBe('dave');
    });

    it('checks that server-side pagination correctly slices and returns metadata (limit and offset)', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'female', sexual_preference: 'male', biography: 'Bio', latitude: 13.7563, longitude: 100.5018, fame_rating: 20, avatar_count: '1' }],
      } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'female', sexual_preference: 'male', latitude: 13.7563, longitude: 100.5018, fame_rating: 20 }],
      } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [
          { id: 2, username: 'user1', age: 25, fame_rating: 50, common_tags_count: 1, latitude: 13.7563, longitude: 100.5018 },
          { id: 3, username: 'user2', age: 26, fame_rating: 60, common_tags_count: 2, latitude: 13.7563, longitude: 100.5018 },
          { id: 4, username: 'user3', age: 27, fame_rating: 70, common_tags_count: 3, latitude: 13.7563, longitude: 100.5018 },
        ],
      } as any);

      const result = await getBrowsingCandidates(1, { limit: 1, offset: 1 });
      expect(result.total).toBe(3);
      expect(result.limit).toBe(1);
      expect(result.offset).toBe(1);
      expect(result.data).toHaveLength(1);
      expect(result.data[0].username).toBe('user2'); // Second user due to offset 1
    });

    it('checks that candidates outside the maxDistance filter are excluded', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'female', sexual_preference: 'male', biography: 'Bio', latitude: 13.7563, longitude: 100.5018, fame_rating: 20, avatar_count: '1' }],
      } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'female', sexual_preference: 'male', latitude: 13.7563, longitude: 100.5018, fame_rating: 20 }],
      } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [
          { id: 2, username: 'close_user', age: 25, fame_rating: 50, common_tags_count: 1, latitude: 13.7600, longitude: 100.5100 }, // very close
          { id: 5, username: 'far_user', age: 25, fame_rating: 50, common_tags_count: 1, latitude: 18.7883, longitude: 98.9853 }, // Chiang Mai (~580km away)
        ],
      } as any);

      const result = await getBrowsingCandidates(1, { maxDistance: 50 });
      expect(result.data).toHaveLength(1);
      expect(result.data[0].username).toBe('close_user');
    });

    it('checks that an empty data array is returned when no candidates match filters', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'female', sexual_preference: 'male', biography: 'Bio', latitude: 13.7563, longitude: 100.5018, fame_rating: 20, avatar_count: '1' }],
      } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'female', sexual_preference: 'male', latitude: 13.7563, longitude: 100.5018, fame_rating: 20 }],
      } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);

      const result = await getBrowsingCandidates(1);
      expect(result.data).toHaveLength(0);
      expect(result.total).toBe(0);
    });

    it('checks that candidates are sorted correctly by fame rating', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'female', sexual_preference: 'male', biography: 'Bio', latitude: 13.7563, longitude: 100.5018, fame_rating: 20, avatar_count: '1' }],
      } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'female', sexual_preference: 'male', latitude: 13.7563, longitude: 100.5018, fame_rating: 20 }],
      } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [
          { id: 2, username: 'low_fame', age: 25, fame_rating: 10, common_tags_count: 1, latitude: 13.7563, longitude: 100.5018 },
          { id: 3, username: 'high_fame', age: 25, fame_rating: 99, common_tags_count: 1, latitude: 13.7563, longitude: 100.5018 },
        ],
      } as any);

      const result = await getBrowsingCandidates(1, { sortBy: 'fame', order: 'desc' });
      expect(result.data[0].username).toBe('high_fame');
      expect(result.data[1].username).toBe('low_fame');
    });

    it('checks that sorting by age handles missing/null ages gracefully via fallback', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'female', sexual_preference: 'male', biography: 'Bio', latitude: 13.7563, longitude: 100.5018, fame_rating: 20, avatar_count: '1' }],
      } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'female', sexual_preference: 'male', latitude: 13.7563, longitude: 100.5018, fame_rating: 20 }],
      } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [
          { id: 2, username: 'has_age', age: 30, fame_rating: 50, common_tags_count: 1, latitude: 13.7563, longitude: 100.5018 },
          { id: 3, username: 'null_age', age: null, fame_rating: 50, common_tags_count: 1, latitude: 13.7563, longitude: 100.5018 },
        ],
      } as any);

      const result = await getBrowsingCandidates(1, { sortBy: 'age', order: 'asc' });
      expect(result.data).toHaveLength(2);
      expect(result.data[0].username).toBe('null_age');
      expect(result.data[1].username).toBe('has_age');
    });
  });
});
