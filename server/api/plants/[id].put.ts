// server/api/plants/[id].put.ts
import { db, handleDatatableFetchError, validateFieldId } from '~/server/utils/db';
import { requireAuth } from '~/server/utils/session';
import { mapPlantBodyToDbFields, validateFieldName, validateTaxonomyIds } from '~/server/utils/plants.db';
import type { PlantModelPost } from '~/types/plant-models';
import { getRouterParams, type H3Event } from 'h3';

const handler = async (event: H3Event, dbInstance = db) => {
  const context = 'plants';
  await requireAuth(dbInstance, event);
  const body = (await readBody(event)) as PlantModelPost;
  const params = getRouterParams(event);
  const plant_id = parseInt(params['id'] as string);

  validateFieldId(plant_id);

  validateFieldName(body);

  validateTaxonomyIds(body);

  let changes: number;
  try {
    const { user_id: _creator, ...editableData } = mapPlantBodyToDbFields(body);
    const values = Object.values(editableData);
    changes = dbInstance
      .prepare(
        `
      UPDATE plants 
      SET 
      name = ?, 
      species_id = ?, 
      family_id = ?, 
      genus_id = ?, 
      common_name = ?, 
      variety = ?, 
      flower_color = ?, 
      is_personal = ?, 
      is_favorite = ?, 
      acquired_date = ?, 
      notes = ?, 
      light_pref = ?, 
      water_pref = ?, 
      soil_type = ?, 
      plant_zones = ?, 
      plant_use = ?, 
      has_fragrance = ?, 
      fragrance_description = ?, 
      is_petsafe = ?, 
      can_sell = ?, 
      updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
      `
      )
      .run(...values, plant_id).changes;
  } catch (error) {
    throw handleDatatableFetchError(context, error);
  }

  if (!changes) throw createError({ statusCode: 404, statusMessage: 'Plant not found' });
  return { success: true, id: plant_id };
};

export default defineEventHandler((event) => handler(event));

export { handler };
