/**
 * API endpoint to get all propagation records
 * GET /api/propagation
 * Optional query param: plantId to filter by a specific plant
 */
import { db } from '~/server/utils/db';
import { requireAuth } from '~/server/utils/session';
import { handleError } from '~/server/utils/errors';
import { propagationWithPlantToResponse, type PropagationWithPlantRow } from '~/server/utils/propagation';
import type { H3Event } from 'h3';

export default defineEventHandler(async (event: H3Event) => {
  await requireAuth(db, event);
  try {
    // Get query parameters
    const query = getQuery(event);
    const plantId = query.plantId ? Number(query.plantId) : null;

    // Create base query
    let sqlQuery = `
      SELECT 
        pp.*,
        p.name as plantName,
        ps.name as species
      FROM plant_propagation pp
      JOIN plants p ON pp.plant_id = p.id
      LEFT JOIN plant_species ps ON p.species_id = ps.id
      WHERE 1 = 1
    `;

    // Add plant filter if specified
    const params: number[] = [];
    if (plantId) {
      sqlQuery += ` AND pp.plant_id = ?`;
      params.push(plantId);
    }

    // Add order
    sqlQuery += ` ORDER BY pp.prop_date DESC`;

    // Execute query
    const propagations = db.prepare<number[], PropagationWithPlantRow>(sqlQuery).all(...params);

    // Map DB column names to camelCase for frontend
    const mappedPropagations = propagations.map(propagationWithPlantToResponse);

    return {
      success: true,
      data: mappedPropagations,
    };
  } catch (error) {
    const apiError = handleError(error, 'Error fetching propagation records');
    throw createError({
      statusCode: apiError.statusCode,
      message: apiError.message,
    });
  }
});
