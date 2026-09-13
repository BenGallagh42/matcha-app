import { describe, it, expect, vi, beforeEach } from 'vitest';
import pool from '../../src/config/db';
import { Request, Response } from 'express';
import { getTagsHandler } from '../../src/routes/tags.routes';

vi.mock('../../src/config/db', () => ({
  default: {
    query: vi.fn(),
  },
}));

describe('GET /api/tags - Route Handler', () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockReq = {};
    mockRes = {
      json: vi.fn(),
      status: vi.fn().mockReturnThis(),
    };
  });

  it('should return all available tags sorted alphabetically', async () => {
    vi.mocked(pool.query).mockResolvedValueOnce({
      rows: [
        { id: 1, name: 'art' },
        { id: 2, name: 'coding' },
        { id: 3, name: 'gaming' },
      ],
    } as any);

    await getTagsHandler(mockReq as Request, mockRes as Response);

    expect(pool.query).toHaveBeenCalledWith(
      'SELECT id, name FROM tags ORDER BY name ASC'
    );
    expect(mockRes.json).toHaveBeenCalledWith([
      { id: 1, name: 'art' },
      { id: 2, name: 'coding' },
      { id: 3, name: 'gaming' },
    ]);
  });

  it('should return 500 when database query fails', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(pool.query).mockRejectedValueOnce(new Error('DB Connection Error'));

    await getTagsHandler(mockReq as Request, mockRes as Response);

    expect(mockRes.status).toHaveBeenCalledWith(500);
    expect(mockRes.json).toHaveBeenCalledWith({
      error: 'Internal server error while fetching tags.',
    });
    spy.mockRestore();
  });
});
