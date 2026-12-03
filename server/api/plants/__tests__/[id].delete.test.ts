import { describe, expect, vi, it, beforeEach, afterEach } from 'vitest';
import { useDBTestUtils, useH3TestUtils } from '~/test/setup';
import { createMockH3Event } from '~/test/mocks/h3-events';
import type { Database } from 'better-sqlite3';
import type { Plant } from '~/types';
import type { H3Error } from 'h3';

// Mock session authentication
vi.mock('~/server/utils/session', () => ({
  requireAuth: vi.fn((db, event) =>
    Promise.resolve({
      id: 1,
      username: 'testuser',
      email: 'test@example.com',
    })
  ),
}));

describe('DELETE /api/plants/:id', async () => {
  let dbInstance: Database;
  useH3TestUtils();

  const insertPlant = (dbInstance: Database): number => {
    const insertStmt = dbInstance.prepare(
      `INSERT INTO plants (user_id, name, species_id, family_id, genus_id, common_name, variety, flower_color, is_personal, is_favorite, acquired_date, notes, light_pref, water_pref, soil_type, plant_zones, plant_use, has_fragrance, fragrance_description, is_petsafe, can_sell) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertStmt.run(
      1,
      'Original Plant',
      null,
      null,
      null,
      'Original Common Name',
      'Original Variety',
      'Blue',
      1,
      1,
      '2023-01-01',
      'Original notes',
      'Shade',
      'Low',
      'Sandy',
      '3-7',
      'Edible',
      0,
      'Sweet',
      0,
      1
    );
    // Get the inserted plant's ID
    const plantId = (dbInstance.prepare('SELECT last_insert_rowid() as id').get() as Plant).id;
    return plantId as number;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    dbInstance = useDBTestUtils();
  });

  afterEach(() => {
    dbInstance.close();
  });

  const handler = await import('../[id].delete');

  it('deletes an existing plant for valid request', async () => {
    const plantId = insertPlant(dbInstance);
    const event = createMockH3Event({
      body: {},
      params: { id: plantId.toString() },
    });
    const response = (await handler.handler(event, dbInstance)) as { success: boolean };
    expect(response).toBeDefined();
    expect(response.success).toBe(true);
  });

  it('removes all dependent plant records when the creator deletes', async () => {
    const plantId = insertPlant(dbInstance);
    dbInstance.prepare("INSERT INTO care_logs (plant_id, action_type) VALUES (?, 'watering')").run(plantId);
    dbInstance.prepare('INSERT INTO care_schedules (plant_id) VALUES (?)').run(plantId);
    dbInstance
      .prepare("INSERT INTO market_price (plant_id, date_checked, price) VALUES (?, '2025-01-01', 1)")
      .run(plantId);
    dbInstance.prepare('INSERT INTO plant_propagation (plant_id) VALUES (?)').run(plantId);
    dbInstance.prepare('INSERT INTO plant_inventory (plant_id) VALUES (?)').run(plantId);
    dbInstance.prepare('INSERT INTO personal_plants (plant_id) VALUES (?)').run(plantId);
    dbInstance
      .prepare("INSERT INTO plant_photos (plant_id, filename, mime_type, guid) VALUES (?, 'photo', 'image/jpeg', 'id')")
      .run(plantId);

    expect(await handler.handler(createMockH3Event({ params: { id: String(plantId) } }), dbInstance)).toEqual({
      success: true,
    });
    for (const table of [
      'care_logs',
      'care_schedules',
      'market_price',
      'plant_propagation',
      'plant_inventory',
      'personal_plants',
      'plant_photos',
    ]) {
      expect(dbInstance.prepare(`SELECT COUNT(*) AS count FROM ${table} WHERE plant_id = ?`).get(plantId)).toEqual({
        count: 0,
      });
    }
    expect(dbInstance.prepare('SELECT id FROM plants WHERE id = ?').get(plantId)).toBeUndefined();
  });

  it('rejects deletion by a non-creator, including an administrator', async () => {
    dbInstance.prepare("INSERT INTO users (id, username, password) VALUES (2, 'other', 'unused')").run();
    const plantId = dbInstance.prepare("INSERT INTO plants (user_id, name) VALUES (2, 'Shared')").run().lastInsertRowid;
    dbInstance.prepare("INSERT INTO care_logs (plant_id, action_type) VALUES (?, 'watering')").run(plantId);
    const { requireAuth } = await import('~/server/utils/session');
    const administrator = {
      id: 1,
      username: 'admin',
      email: 'admin@example.test',
      role: 'admin',
    };
    vi.mocked(requireAuth).mockResolvedValueOnce(administrator);
    await expect(
      handler.handler(createMockH3Event({ params: { id: String(plantId) } }), dbInstance)
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(dbInstance.prepare('SELECT user_id FROM plants WHERE id = ?').get(plantId)).toEqual({ user_id: 2 });
    expect(dbInstance.prepare('SELECT COUNT(*) AS count FROM care_logs WHERE plant_id = ?').get(plantId)).toEqual({
      count: 1,
    });
  });

  it('rejects unauthenticated deletion without changing the plant', async () => {
    const plantId = insertPlant(dbInstance);
    const { requireAuth } = await import('~/server/utils/session');
    vi.mocked(requireAuth).mockRejectedValueOnce(Object.assign(new Error('Unauthorized'), { statusCode: 401 }));
    await expect(
      handler.handler(createMockH3Event({ params: { id: String(plantId) } }), dbInstance)
    ).rejects.toMatchObject({ statusCode: 401 });
    expect(dbInstance.prepare('SELECT id FROM plants WHERE id = ?').get(plantId)).toEqual({ id: plantId });
  });

  it('should return 500 if plantId is missing', async () => {
    const event = createMockH3Event({
      body: {},
    });
    try {
      await handler.handler(event, dbInstance);
    } catch (error) {
      await expect(error as H3Error).toMatchObject({
        statusCode: 500,
        message: 'Valid plant ID is required',
      });
    }
  });
});
