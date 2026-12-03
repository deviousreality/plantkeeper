// server/api/plants/[id]/photos.get.ts
import { db, validateFieldId } from '~/server/utils/db';
import { PlantPhotosSizeType } from '~/types';
import type { PlantPhotosTableRow } from '~/types';
import { requireAuth } from '~/server/utils/session';
import { plantPhotosTableRowsToPlantPhotos } from '~/server/utils/plant_photos.db';
import { getRouterParam, type H3Event } from 'h3';

export async function handler(event: H3Event, dbInstance = db) {
  await requireAuth(dbInstance, event);
  const plant_id = parseInt(getRouterParam(event, 'id') as string) as number;

  validateFieldId(plant_id);

  try {
    // Fetch photos for the plant (only small size for thumbnails)
    const plantPhotosRows = dbInstance
      .prepare(
        `
        SELECT * 
        FROM plant_photos
        WHERE plant_id = ? AND size_type = ?
        ORDER BY created_at DESC
      `
      )
      .all(plant_id, PlantPhotosSizeType.Small) as PlantPhotosTableRow[];

    const plantPhotos = plantPhotosTableRowsToPlantPhotos(plantPhotosRows);

    // Convert the photos to base64 for frontend display
    const processedPhotos = plantPhotos.map((plantPhoto) => {
      return {
        id: plantPhoto.id,
        plant_id: plantPhoto.plant_id,
        filename: plantPhoto.filename,
        image: plantPhoto.image,
        mime_type: plantPhoto.mime_type,
        size_type: plantPhoto.size_type,
        created_at: plantPhoto.created_at,
      };
    });

    return {
      photos: processedPhotos,
    };
  } catch (error) {
    console.error('Error fetching plant photos:', error instanceof Error ? error.message : String(error));
    throw createError({
      statusCode: 500,
      message: 'Failed to fetch plant photos',
    });
  }
}

export default defineEventHandler((event) => handler(event));
