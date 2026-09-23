# Fame Rating Formula

Matcha calculates a dynamic **Fame Rating** (from 0 to 100) for every user to measure account activity, engagement, and profile popularity.

* **Why have it?**
  - Prevents inactive or abandoned "ghost" accounts from clogging up discovery feeds.
  - Rewards users who actively receive profile views, likes, and matches.

---

## Diagram

```mermaid
graph TD
    Interactions[User Profile Interactions] --> A[Likes Received]
    Interactions --> B[Matches Made]
    Interactions --> C[Profile Views]

    A & B & C --> Formula["Fame Score Formula"]
    Formula --> Result([Fame Rating Value])
```

## The Formula & Calculation

The rating is computed using a base score combined with weighted interaction counts, then clamped to a strict **0 to 100 scale**:

$$\text{Fame Rating} = \min\left(100, \max\left(0, 10 + (\text{likes} \times 5) + (\text{views} \times 1) + (\text{matches} \times 10)\right)\right)$$

* **Base Score**: +10 points (starting baseline for every account)
* **Views Received**: +1 point each
* **Likes Received**: +5 points each
* **Matches Made**: +10 points each

---

## Code Implementation (`fameRating.util.ts`)

```typescript
import pool from '../config/db';

// Pure function: easy to test, no DB dependency.
// Formula: Base 10 + Likes (x5) + Views (x1) + Matches (x10), capped 0-100.
export function computeFameRating(likesCount: number, viewsCount: number, matchesCount: number): number {
  const score = 10 + likesCount * 5 + viewsCount * 1 + matchesCount * 10;
  return Math.min(100, Math.max(0, score));
}

// Fetches counts from the DB, computes the score, and saves it.
export async function recalculateUserFameRating(userId: number): Promise<number> {
  const likesRes = await pool.query('SELECT COUNT(*) FROM likes WHERE liked_id = $1', [userId]);
  const viewsRes = await pool.query('SELECT COUNT(*) FROM views WHERE viewed_id = $1', [userId]);
  const matchesRes = await pool.query(
    `SELECT COUNT(*) FROM likes l1
     JOIN likes l2 ON l1.liker_id = l2.liked_id AND l1.liked_id = l2.liker_id
     WHERE l1.liker_id = $1`,
    [userId]
  );

  const likes = parseInt(likesRes.rows[0].count, 10);
  const views = parseInt(viewsRes.rows[0].count, 10);
  const matches = parseInt(matchesRes.rows[0].count, 10);

  const fameRating = computeFameRating(likes, views, matches);

  await pool.query('UPDATE profiles SET fame_rating = $1 WHERE user_id = $2', [fameRating, userId]);
  return fameRating;
}

```
