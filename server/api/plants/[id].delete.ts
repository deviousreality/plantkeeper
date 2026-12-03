// server/api/plants/[id].delete.ts
import { db, handleDataTableTransactionError, validateFieldId } from '~/server/utils/db';
import { requireAuth } from '~/server/utils/session';
import { getRouterParams, type H3Event } from 'h3';

const handler = async (event: H3Event, dbInstance = db) => {
  const context = 'plants';
  // Get authenticated user from session
  const user = await requireAuth(dbInstance, event);
  const params = getRouterParams(event);
  const plant_id = parseInt(params['id'] as string);

  validateFieldId(plant_id);

  let result: 'not-found' | 'forbidden' | 'deleted';
  try {
    const transaction = dbInstance.transaction(() => {
      const plant = dbInstance
        .prepare<[number], { user_id: number }>('SELECT user_id FROM plants WHERE id = ?')
        .get(plant_id);
      if (!plant) return 'not-found' as const;
      if (plant.user_id !== user.id) return 'forbidden' as const;
      for (const table of [
        'care_logs',
        'care_schedules',
        'market_price',
        'plant_propagation',
        'plant_inventory',
        'personal_plants',
        'plant_photos',
      ]) {
        dbInstance.prepare(`DELETE FROM ${table} WHERE plant_id = ?`).run(plant_id);
      }
      dbInstance.prepare('DELETE FROM plants WHERE id = ?').run(plant_id);
      return 'deleted' as const;
    });
    result = transaction.immediate();
  } catch (error) {
    handleDataTableTransactionError(dbInstance, error, context, '');
    return null;
  }
  if (result === 'not-found') throw createError({ statusCode: 404, statusMessage: 'Plant not found' });
  if (result === 'forbidden') {
    throw createError({ statusCode: 403, statusMessage: 'Not authorized to delete this plant' });
  }
  return { success: true };
};

export default defineEventHandler((event) => handler(event));

export { handler };
