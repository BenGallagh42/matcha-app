import pool from '../config/db';
import { faker } from '@faker-js/faker';
import bcrypt from 'bcrypt';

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

    const passwordHash = await bcrypt.hash('Password123!', 10);
    const createdUserIds: number[] = [];

    // 2. Generate 500 Seed Users and Profiles
    for (let i = 0; i < 500; i++) {
      const gender = faker.helpers.arrayElement(['female', 'male'] as const);
      const firstName = faker.person.firstName(gender);
      const lastName = faker.person.lastName();
      const usernameGenerator = (faker.internet as any).username || (faker.internet as any).userName;
      const username = `${usernameGenerator.call(faker.internet, { firstName, lastName }).toLowerCase()}_${i}`;
      const email = `seed_user_${i}@example.com`;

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

      await client.query(
        `INSERT INTO profiles (user_id, gender, sexual_preference, biography, birthdate, fame_rating, latitude, longitude, location_name, is_online)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          userId,
          gender,
          faker.helpers.arrayElement(['male', 'female', 'bisexual']),
          faker.lorem.paragraph(),
          birthdate,
          faker.number.float({ min: 10, max: 95, fractionDigits: 2 }),
          latitude,
          longitude,
          'Bangkok, Thailand',
          faker.datatype.boolean()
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

    // 3. Seed Interactions (Views, Likes, Matches, Messages, Blocks, Reports)

    // Profile Views
    for (let i = 0; i < 300; i++) {
      const viewer = faker.helpers.arrayElement(createdUserIds);
      const viewed = faker.helpers.arrayElement(createdUserIds);
      if (viewer !== viewed) {
        await client.query(
          `INSERT INTO views (viewer_id, viewed_id) VALUES ($1, $2)`,
          [viewer, viewed]
        );
      }
    }

    // Likes & Mutual Matches with Chat Messages
    const matchedPairs: Set<string> = new Set();

    for (let i = 0; i < 80; i++) {
      const u1 = faker.helpers.arrayElement(createdUserIds);
      const u2 = faker.helpers.arrayElement(createdUserIds);
      if (u1 === u2) continue;

      // Single-sided like
      await client.query(
        `INSERT INTO likes (liker_id, liked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [u1, u2]
      );

      // 40% chance of reciprocal match
      if (faker.datatype.boolean({ probability: 0.4 })) {
        await client.query(
          `INSERT INTO likes (liker_id, liked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [u2, u1]
        );

        const pairKey = [u1, u2].sort((a, b) => a - b).join('-');
        if (!matchedPairs.has(pairKey)) {
          matchedPairs.add(pairKey);

          // Seed 2-5 chat messages for mutual match
          const msgCount = faker.number.int({ min: 2, max: 5 });
          for (let m = 0; m < msgCount; m++) {
            const sender = m % 2 === 0 ? u1 : u2;
            const receiver = sender === u1 ? u2 : u1;
            await client.query(
              `INSERT INTO messages (sender_id, receiver_id, content, is_read)
               VALUES ($1, $2, $3, $4)`,
              [sender, receiver, faker.lorem.sentence(), faker.datatype.boolean()]
            );
          }
        }
      }
    }

    // Blocks (Sample 5 blocks)
    for (let i = 0; i < 5; i++) {
      const blocker = faker.helpers.arrayElement(createdUserIds);
      const blocked = faker.helpers.arrayElement(createdUserIds);
      if (blocker !== blocked) {
        await client.query(
          `INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [blocker, blocked]
        );
      }
    }

    // Reports (Sample 5 reports)
    for (let i = 0; i < 5; i++) {
      const reporter = faker.helpers.arrayElement(createdUserIds);
      const reported = faker.helpers.arrayElement(createdUserIds);
      if (reporter !== reported) {
        await client.query(
          `INSERT INTO reports (reporter_id, reported_id, reason) VALUES ($1, $2, $3)`,
          [reporter, reported, faker.helpers.arrayElement(['Inappropriate photo', 'Fake account', 'Harassment', 'Spam'])]
        );
      }
    }

    await client.query('COMMIT');
    console.log('✅ Successfully seeded database with complete interactions!');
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
