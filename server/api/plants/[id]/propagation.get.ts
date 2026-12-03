/**
 * API endpoint to get propagation records for a specific plant
 * GET /api/plants/[id]/propagation
 */
import { db, nullToUndefined } from '~/server/utils/db';
import { requireAuth } from '~/server/utils/session';
import type { H3Event } from 'h3';

export async function handler(event: H3Event, dbInstance = db) {
  await requireAuth(dbInstance, event);
  try {
    // Get plant ID from URL
    const plantId = event.context.params?.id;
    if (!plantId) {
      throw createError({
        statusCode: 400,
        message: 'Plant ID is required',
      });
    }

    const plant = dbInstance.prepare('SELECT id FROM plants WHERE id = ?').get(plantId);

    if (!plant) {
      throw createError({
        statusCode: 404,
        message: 'Plant not found',
      });
    }

    // Get propagation records for this plant
    const propagationsRaw = dbInstance
      .prepare(
        `
      SELECT * FROM plant_propagation
      WHERE plant_id = ?
      ORDER BY prop_date DESC
    `
      )
      .all(plantId);

    // Convert nulls to undefined and map DB column names to camelCase for frontend
    const propagations = nullToUndefined(propagationsRaw).map((p: any) => ({
      id: p.id,
      plantId: p.plant_id,
      propType: p.prop_type,
      seedSource: p.seed_source,
      cuttingSource: p.cutting_source,
      propDate: p.prop_date,
      initialCount: p.initial_count,
      currentCount: p.current_count,
      transplantDate: p.transplant_date,
      notes: p.notes,
      zeroCoutNotes: p.zero_count_notes,
    }));

    return {
      success: true,
      data: propagations,
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) throw error;
    console.error('Error fetching plant propagation records:', error instanceof Error ? error.message : String(error));
    throw createError({
      statusCode: 500,
      message: 'Error fetching plant propagation records',
    });
  }
}

export default defineEventHandler((event) => handler(event));
