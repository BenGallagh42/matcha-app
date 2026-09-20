import pool from '../config/db';
import { faker } from '@faker-js/faker';
import { hashPassword } from '../utils/password.util';

async function seed() {
  console.log('🌱 Starting comprehensive database seed...');
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Seed Common Interest Tags
    const defaultTags = ['coding', 'music', 'gaming', 'art', 'vegan', 'travel', 'fitness', 'reading', 'coffee', 'photography'];
    const tagIds: number[] = [];

    for (const tag of defaultTags) {
      const res = await client.query<{ id: number }>(
        `INSERT INTO tags (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name=EXCLUDED.name RETURNING id`,
        [tag]
      );
      tagIds.push(res.rows[0].id);
    }

    const createdUserIds: number[] = [];

    // 2. Generate 500 Seed Users and Profiles
    for (let i = 0; i < 500; i++) {
      const gender = faker.helpers.arrayElement(['female', 'male'] as const);
      const firstName = faker.person.firstName(gender);
      const lastName = faker.person.lastName();
      const usernameGenerator = (faker.internet as any).username || (faker.internet as any).userName;
      const username = `${usernameGenerator.call(faker.internet, { firstName, lastName }).toLowerCase()}_${i}`;
      const email = `seed_user_${i}@example.com`;

      const passwordHash = await hashPassword('Password123!');

      const userRes = await client.query<{ id: number }>(
        `INSERT INTO users (email, username, first_name, last_name, password_hash, is_verified)
         VALUES ($1, $2, $3, $4, $5, true) RETURNING id`,
        [email, username, firstName, lastName, passwordHash]
      );
      const userId = userRes.rows[0].id;
      createdUserIds.push(userId);

      // Coordinates around Bangkok
      const latitude = faker.location.latitude({ max: 13.80, min: 13.70 });
      const longitude = faker.location.longitude({ max: 100.60, min: 100.48 });
      const birthdate = faker.date.birthdate({ min: 18, max: 45, mode: 'age' });

      // Placeholder profile insert (fame_rating will be calculated after interactions)
      await client.query(
        `INSERT INTO profiles (user_id, gender, sexual_preference, biography, birthdate, fame_rating, latitude, longitude, location_name, is_online)
         VALUES ($1, $2, $3, $4, $5, 10.0, $6, $7, $8, $9)`,
        [
          userId,
          gender,
          faker.helpers.arrayElement(['male', 'female', 'bisexual']),
          faker.lorem.paragraph(),
          birthdate,
          latitude,
          longitude,
          'Bangkok, Thailand',
          false
        ]
      );

      // Assign 2-4 Random Tags
      const userTags = faker.helpers.arrayElements(tagIds, { min: 2, max: 4 });
      for (const tagId of userTags) {
        await client.query(
          `INSERT INTO profile_tags (user_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [userId, tagId]
        );
      }

      // Add 1 to 5 Profile Pictures (first one is designated as profile picture)
      const photoCount = faker.number.int({ min: 1, max: 5 });
      for (let p = 0; p < photoCount; p++) {
        const isProfilePicture = p === 0;
        const photoUrl = `https://picsum.photos/seed/${userId}-${p + 1}/400/400`;

        await client.query(
          `INSERT INTO pictures (user_id, url, is_profile_picture)
           VALUES ($1, $2, $3)`,
          [userId, photoUrl, isProfilePicture]
        );
      }
    }

    // 3. Seed Interactions (Views, Likes, Matches, Messages)
    console.log('💬 Seeding interactions, views, likes, and matches...');

    // Track counts per user to calculate true fame rating later
    const interactionStats: Record<number, { views: number; likes: number; matches: number }> = {};
    createdUserIds.forEach(id => {
      interactionStats[id] = { views: 0, likes: 0, matches: 0 };
    });

    for (const userId of createdUserIds) {
      // Pick random distinct users to interact with
      const otherUsers = faker.helpers.arrayElements(
        createdUserIds.filter(id => id !== userId),
        faker.number.int({ min: 5, max: 20 })
      );

      for (const targetId of otherUsers) {
        // Seed a profile view
        await client.query(
          `INSERT INTO views (viewer_id, viewed_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [userId, targetId]
        );
        interactionStats[targetId].views += 1;

        // Seed a like (with 40% probability)
        if (Math.random() < 0.4) {
          await client.query(
            `INSERT INTO likes (liker_id, liked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [userId, targetId]
          );
          interactionStats[targetId].likes += 1;

          // Check if it creates a mutual match (if target also likeduserId back)
          const reverseLike = await client.query(
            `SELECT 1 FROM likes WHERE liker_id = $1 AND liked_id = $2`,
            [targetId, userId]
          );

          if (reverseLike.rows.length > 0) {
            interactionStats[userId].matches += 1;
            interactionStats[targetId].matches += 1;

            // Seed a starter chat message between matched users
            await client.query(
              `INSERT INTO messages (sender_id, receiver_id, content) VALUES ($1, $2, $3)`,
              [userId, targetId, faker.lorem.sentence()]
            );
          }
        }
      }
    }

    // 4. Update real computed fame ratings based on interactions formula: 10 + likes * 5 + views * 1 + matches * 10
    console.log('Calculating and updating real fame ratings...');
    for (const userId of createdUserIds) {
      const stats = interactionStats[userId];
      const fameRating = 10 + (stats.likes * 5) + (stats.views * 1) + (stats.matches * 10);

      await client.query(
        `UPDATE profiles SET fame_rating = $1 WHERE user_id = $2`,
        [fameRating, userId]
      );
    }

    await client.query('COMMIT');
    console.log('✅ Database seeding completed.');
    process.exit(0);
  } catch (error: unknown) {
    await client.query('ROLLBACK');
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  } finally {
    client.release();
  }
}

seed();
