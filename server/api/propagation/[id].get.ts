/**
 * API endpoint to get details of a specific propagation record
 * GET /api/propagation/[id]
 */
import { db } from '~/server/utils/db';
import { requireAuth } from '~/server/utils/session';
import { propagationWithPlantToResponse, type PropagationWithPlantRow } from '~/server/utils/propagation';
import type { H3Event } from 'h3';

export async function handler(event: H3Event, dbInstance = db) {
  await requireAuth(dbInstance, event);

  // Get propagation ID from URL
  const id = event.context.params?.id;
  if (!id) {
    throw createError({
      statusCode: 400,
      message: 'Propagation ID is required',
    });
  }

  // Fetch propagation record with plant information
  const propagation = dbInstance
    .prepare<[string], PropagationWithPlantRow>(
      `
      SELECT 
        pp.*,
        p.name as plantName,
        ps.name as species
      FROM plant_propagation pp
      JOIN plants p ON pp.plant_id = p.id
      LEFT JOIN plant_species ps ON p.species_id = ps.id
      WHERE pp.id = ?
    `
    )
    .get(id);

  if (!propagation) {
    throw createError({
      statusCode: 404,
      message: 'Propagation record not found',
    });
  }

  // Map DB column names to camelCase for frontend
  const mappedPropagation = {
    ...propagationWithPlantToResponse(propagation),
    zeroCountNotes: propagation.zero_count_notes,
  };

  return {
    success: true,
    data: mappedPropagation,
  };
}

export default defineEventHandler((event) => handler(event));
