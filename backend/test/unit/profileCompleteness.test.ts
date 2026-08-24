import { describe, it, expect, vi, beforeEach } from 'vitest';
import pool from '../../src/config/db';
import { isProfileComplete } from '../../src/modules/browsing/browsing.service';

vi.mock('../../src/config/db', () => ({
  default: {
    query: vi.fn(),
  },
}));

describe('Profile Completeness Gate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return false if user profile does not exist', async () => {
    vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);

    const complete = await isProfileComplete(1);
    expect(complete).toBe(false);
  });

  it('should return false if bio, gender, or orientation are missing', async () => {
    vi.mocked(pool.query).mockResolvedValueOnce({
      rows: [
        {
          gender: null,
          sexual_preference: 'bisexual',
          biography: 'Hello world',
          latitude: 13.75,
          longitude: 100.5,
          avatar_count: '1',
        },
      ],
    } as any);

    const complete = await isProfileComplete(1);
    expect(complete).toBe(false);
  });

  it('should return false if location coordinates are missing', async () => {
    vi.mocked(pool.query).mockResolvedValueOnce({
      rows: [
        {
          gender: 'male',
          sexual_preference: 'bisexual',
          biography: 'Hello world',
          latitude: null,
          longitude: null,
          avatar_count: '1',
        },
      ],
    } as any);

    const complete = await isProfileComplete(1);
    expect(complete).toBe(false);
  });

  it('should return false if avatar count is 0', async () => {
    vi.mocked(pool.query).mockResolvedValueOnce({
      rows: [
        {
          gender: 'male',
          sexual_preference: 'bisexual',
          biography: 'Hello world',
          latitude: 13.75,
          longitude: 100.5,
          avatar_count: '0',
        },
      ],
    } as any);

    const complete = await isProfileComplete(1);
    expect(complete).toBe(false);
  });

  it('should return true when all profile fields and avatar are present', async () => {
    vi.mocked(pool.query).mockResolvedValueOnce({
      rows: [
        {
          gender: 'male',
          sexual_preference: 'bisexual',
          biography: 'Coding student',
          latitude: 13.7563,
          longitude: 100.5018,
          avatar_count: '1',
        },
      ],
    } as any);

    const complete = await isProfileComplete(1);
    expect(complete).toBe(true);
  });
});
