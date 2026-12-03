import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Database } from 'better-sqlite3';
import { useDBTestUtils, useH3TestUtils } from '~/test/setup';
import { createMockH3Event } from '~/test/mocks/h3-events';

vi.mock('~/server/utils/session', () => ({
  requireAuth: vi.fn().mockResolvedValue({ id: 1, username: 'testuser' }),
}));

describe('POST /api/personal', async () => {
  let db: Database;
  useH3TestUtils();
  const { default: handler } = await import('../index.post');

  beforeEach(() => {
    vi.clearAllMocks();
    db = useDBTestUtils();
    db.prepare("INSERT INTO users (id, username, password) VALUES (2, 'other', 'unused')").run();
    db.prepare("INSERT INTO plants (id, user_id, name) VALUES (2, 2, 'Shared')").run();
  });
  afterEach(() => db.close());

  it('creates a personal record for another user\'s plant', async () => {
    const event = createMockH3Event({ body: { plant_id: 2, count: 3 } });
    await expect(handler(event)).resolves.toMatchObject({ plant_id: 2, count: 3 });
  });

  it('denies unauthenticated writes', async () => {
    const { requireAuth } = await import('~/server/utils/session');
    vi.mocked(requireAuth).mockRejectedValueOnce(Object.assign(new Error('Unauthorized'), { statusCode: 401 }));
    const event = createMockH3Event({ body: { plant_id: 2, count: 3 } });
    await expect(handler(event)).rejects.toMatchObject({ statusCode: 401 });
    expect(db.prepare('SELECT COUNT(*) AS count FROM personal_plants').get()).toEqual({ count: 0 });
  });
});
