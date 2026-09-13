import { Router, Request, Response } from 'express';
import pool from '../config/db';

const router = Router();

export async function getTagsHandler(_req: Request, res: Response): Promise<void> {
  try {
    const result = await pool.query<{ id: number; name: string }>(
      `SELECT id, name FROM tags ORDER BY name ASC`
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Failed to fetch tags:', error);
    res.status(500).json({ error: 'Internal server error while fetching tags.' });
  }
}

router.get('/', getTagsHandler);

export default router;
