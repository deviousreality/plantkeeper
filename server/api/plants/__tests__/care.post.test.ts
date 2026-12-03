import { afterEach, describe, expect, it, vi } from 'vitest';
import { useDBTestUtils, useH3TestUtils } from '~/test/setup';
import { createMockH3Event } from '~/test/mocks/h3-events';
import { requireAuth } from '~/server/utils/session';

vi.mock('~/server/utils/session', () => ({
  requireAuth: vi.fn().mockResolvedValue({ id: 1, username: 'testuser', email: null }),
}));

useH3TestUtils();
const { handler } = await import('../[id]/care.post');

describe('POST /api/plants/:id/care', () => {
  const databases: ReturnType<typeof useDBTestUtils>[] = [];
  afterEach(() => {
    for (const db of databases.splice(0)) db.close();
  });

  it('rejects unauthenticated writes without adding a care log', async () => {
    const db = useDBTestUtils();
    databases.push(db);
    vi.mocked(requireAuth).mockRejectedValueOnce(Object.assign(new Error('Unauthorized'), { statusCode: 401 }));
    const event = createMockH3Event({ params: { id: '1' }, body: { actionType: 'watering' } });
    await expect(handler(event, db)).rejects.toMatchObject({ statusCode: 401 });
    expect(db.prepare('SELECT COUNT(*) AS count FROM care_logs').get()).toEqual({ count: 0 });
  });

  it('allows an authenticated user to record care for a shared plant', async () => {
    const db = useDBTestUtils();
    databases.push(db);
    db.prepare("INSERT INTO users (id, username, password) VALUES (2, 'other', 'unused')").run();
    const plant = db.prepare("INSERT INTO plants (user_id, name) VALUES (2, 'Shared plant')").run();
    const event = createMockH3Event({
      params: { id: String(plant.lastInsertRowid) },
      body: { actionType: 'watering' },
    });
    expect(await handler(event, db)).toMatchObject({ success: true });
    expect(db.prepare('SELECT plant_id, action_type FROM care_logs').get()).toEqual({
      plant_id: Number(plant.lastInsertRowid),
      action_type: 'watering',
    });
  });
});
