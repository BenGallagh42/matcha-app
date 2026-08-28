import { describe, it, expect, vi, beforeEach } from 'vitest';
import pool from '../../src/config/db';
import {
  isProfileComplete,
  getBrowsingCandidates,
  searchBrowsingCandidates,
} from '../../src/modules/browsing/browsing.service';

vi.mock('../../src/config/db', () => ({
  default: {
    connect: vi.fn(),
    query: vi.fn(),
  },
}));

describe('Browsing & Match Candidate System', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('isProfileComplete', () => {
    it('should return true for a fully completed profile', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [
          {
            gender: 'female',
            sexual_preference: 'male',
            biography: 'Software developer',
            latitude: 13.7563,
            longitude: 100.5018,
            fame_rating: 50,
            avatar_count: '1',
          },
        ],
      } as any);

      const result = await isProfileComplete(1);
      expect(result).toBe(true);
    });

    it('should return false if avatar count is zero', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [
          {
            gender: 'female',
            sexual_preference: 'male',
            biography: 'Developer',
            latitude: 13.7563,
            longitude: 100.5018,
            fame_rating: 10,
            avatar_count: '0',
          },
        ],
      } as any);

      const result = await isProfileComplete(1);
      expect(result).toBe(false);
    });

    it('should return false if biography or location is missing', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [
          {
            gender: 'male',
            sexual_preference: 'bisexual',
            biography: null,
            latitude: null,
            longitude: null,
            fame_rating: 10,
            avatar_count: '1',
          },
        ],
      } as any);

      const result = await isProfileComplete(1);
      expect(result).toBe(false);
    });
  });

  describe('getBrowsingCandidates', () => {
    it('should throw an error if the user profile is incomplete', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);

      await expect(getBrowsingCandidates(1)).rejects.toThrow('Profile incomplete');
    });

    it('should fetch candidates and calculate distances accurately', async () => {
      // 1. isProfileComplete check
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [
          {
            gender: 'female',
            sexual_preference: 'male',
            biography: 'Bio',
            latitude: 13.7563,
            longitude: 100.5018,
            fame_rating: 20,
            avatar_count: '1',
          },
        ],
      } as any);

      // 2. Fetch current user location
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [
          {
            gender: 'female',
            sexual_preference: 'male',
            latitude: 13.7563,
            longitude: 100.5018,
            fame_rating: 20,
          },
        ],
      } as any);

      // 3. Candidates query execution
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [
          {
            id: 2,
            username: 'bob',
            first_name: 'Bob',
            last_name: 'Smith',
            is_online: true,
            gender: 'male',
            sexual_preference: 'female',
            biography: 'Bob bio',
            fame_rating: 30,
            latitude: 13.7367,
            longitude: 100.5231,
            birthdate: '1995-05-15',
            age: 31,
            avatar_url: 'http://example.com/bob.jpg',
            tags: ['coding', 'sports'],
            common_tags_count: 2,
          },
        ],
      } as any);

      const candidates = await getBrowsingCandidates(1);
      expect(candidates).toHaveLength(1);
      expect(candidates[0].username).toBe('bob');
      expect(candidates[0].distance).toBeGreaterThan(0);
      expect(candidates[0].common_tags_count).toBe(2);
    });

    it('should correctly sort candidates by age, fame, or common tags', async () => {
      // Mock profile complete check
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [
          {
            gender: 'female',
            sexual_preference: 'male',
            biography: 'Bio',
            latitude: 13.7563,
            longitude: 100.5018,
            fame_rating: 20,
            avatar_count: '1',
          },
        ],
      } as any);

      // Mock user details
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'female', sexual_preference: 'male', latitude: 13.7563, longitude: 100.5018, fame_rating: 20 }],
      } as any);

      // Mock candidate list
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
  });

  describe('searchBrowsingCandidates', () => {
    it('should execute search mode bypassing 2-way orientation restriction', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [
          {
            gender: 'female',
            sexual_preference: 'male',
            biography: 'Bio',
            latitude: 13.7563,
            longitude: 100.5018,
            fame_rating: 20,
            avatar_count: '1',
          },
        ],
      } as any);

      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'female', sexual_preference: 'male', latitude: 13.7563, longitude: 100.5018, fame_rating: 20 }],
      } as any);

      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [
          { id: 4, username: 'dave', age: 28, fame_rating: 40, common_tags_count: 0, latitude: 13.7563, longitude: 100.5018 },
        ],
      } as any);

      const results = await searchBrowsingCandidates(1, { minAge: 20, maxAge: 35 });
      expect(results).toHaveLength(1);
      expect(results[0].username).toBe('dave');
    });
  });
});
