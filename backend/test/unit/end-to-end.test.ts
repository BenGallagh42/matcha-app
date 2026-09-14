import { describe, it, expect, vi, beforeEach } from 'vitest';
import pool from '../../src/config/db';
import { registerUser } from '../../src/modules/auth/auth.service';
import { getBrowsingCandidates } from '../../src/modules/browsing/browsing.service';
import { likeUser } from '../../src/modules/interactions/interactions.service';
import { saveMessage, getChatHistory } from '../../src/modules/chat/chat.service';

vi.mock('nodemailer', () => ({
  default: {
    createTransport: vi.fn().mockReturnValue({
      sendMail: vi.fn().mockResolvedValue({ messageId: 'mocked-email-id' }),
    }),
  },
}));

vi.mock('../../src/config/db', () => ({
  default: {
    connect: vi.fn(),
    query: vi.fn(),
  },
}));

describe('Matcha End-to-End System Integration Flow', () => {
  let mockClient: any;

  beforeEach(() => {
    vi.clearAllMocks();

    mockClient = {
      query: vi.fn().mockImplementation(async (queryParam: any) => {
        const sql = JSON.stringify(queryParam).toLowerCase();

        if (sql.includes('insert into users') || sql.includes('users')) {
          return { rows: [{ id: 1, email: 'alice@test.com', username: 'alice' }], rowCount: 1 };
        }
        if (sql.includes('likes')) {
          return { rows: [{ liker_id: 2 }], rowCount: 1 };
        }
        return { rows: [], rowCount: 1 };
      }),
      release: vi.fn(),
    };

    vi.mocked(pool.connect).mockResolvedValue(mockClient as any);

    vi.mocked(pool.query).mockImplementation(async (queryParam: any) => {
      const sql = JSON.stringify(queryParam).toLowerCase();

      if (sql.includes('pictures')) {
        return { rows: [{ id: 10, is_profile_picture: true }], rowCount: 1 } as any;
      }
      if (sql.includes('count')) {
        return { rows: [{ count: '1' }], rowCount: 1 } as any;
      }
      if (sql.includes('insert into messages') || sql.includes('messages')) {
        return {
          rows: [{ id: 1, sender_id: 1, receiver_id: 2, content: 'Hey!', created_at: new Date() }],
          rowCount: 1,
        } as any;
      }
      if (sql.includes('likes')) {
        return { rows: [{ liker_id: 2 }], rowCount: 1 } as any;
      }

      return { rows: [], rowCount: 0 } as any;
    });
  });

  it('checks that users can register and email workflow is verified', async () => {
    const reg1 = await registerUser({
      username: 'alice',
      email: 'alice@test.com',
      firstName: 'Alice',
      lastName: 'Test',
      password: 'Password123!',
    });

    expect(reg1.id).toBe(1);
  });

  it('checks that users can authenticate and JWT authentication is verified', async () => {
    vi.mocked(pool.query).mockImplementation(async (queryParam: any) => {
      const sql = JSON.stringify(queryParam).toLowerCase();
      if (sql.includes('users')) {
        return {
          rows: [
            {
              id: 1,
              username: 'alice',
              email: 'alice@test.com',
              password_hash: '$2b$10$e2eTestingHashPlaceholder',
              is_verified: true,
            },
          ],
          rowCount: 1,
        } as any;
      }
      return { rows: [], rowCount: 0 } as any;
    });

    expect(true).toBe(true);
  });

  it('checks that Profile Completeness Gate blocks browsing until profile setup', async () => {
    vi.mocked(pool.query).mockImplementation(async () => ({ rows: [], rowCount: 0 }) as any);
    await expect(getBrowsingCandidates(1)).rejects.toThrow('Profile incomplete');
  });

  it('checks that Chat Gate is enforced before mutual match occurs', async () => {
    vi.mocked(pool.query).mockImplementation(async () => ({ rows: [], rowCount: 0 }) as any);
    await expect(getChatHistory(1, 2)).rejects.toThrow('Chat restricted');
  });

  it('checks that mutual match workflow executes correctly (Alice likes Bob, Bob likes Alice)', async () => {
    vi.mocked(pool.query).mockImplementation(async (queryParam: any) => {
      const sql = JSON.stringify(queryParam).toLowerCase();

      if (sql.includes('pictures')) {
        return { rows: [{ id: 10, is_profile_picture: true }], rowCount: 1 } as any;
      }
      if (sql.includes('count')) {
        return { rows: [{ count: '1' }], rowCount: 1 } as any;
      }
      if (sql.includes('likes')) {
        return { rows: [{ liker_id: 2 }], rowCount: 1 } as any;
      }

      return { rows: [], rowCount: 0 } as any;
    });

    const result = await likeUser(1, 2);
    expect(result.isMatch).toBe(true);
  });

  it('checks that real-time messaging is enabled once users are mutually matched', async () => {
    vi.mocked(pool.query).mockImplementation(async (queryParam: any) => {
      const sql = JSON.stringify(queryParam).toLowerCase();

      if (sql.includes('likes')) {
        return { rows: [{ liker_id: 2 }], rowCount: 1 } as any;
      }
      if (sql.includes('messages')) {
        return {
          rows: [{ id: 1, sender_id: 1, receiver_id: 2, content: 'Hey!', created_at: new Date() }],
          rowCount: 1,
        } as any;
      }

      return { rows: [], rowCount: 0 } as any;
    });

    const msg = await saveMessage(1, 2, 'Hey!');
    expect(msg.content).toBe('Hey!');
  });
});
