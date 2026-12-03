import type { PropagationType } from '~/types/plant-models';

export interface PropagationWithPlantRow {
  id: number;
  plant_id: number;
  plantName: string;
  species: string | null;
  prop_type: PropagationType | null;
  seed_source: string | null;
  cutting_source: string | null;
  prop_date: string | null;
  initial_count: number | null;
  current_count: number | null;
  transplant_date: string | null;
  notes: string | null;
  zero_count_notes: string | null;
}

export function propagationWithPlantToResponse(record: PropagationWithPlantRow) {
  return {
    id: record.id,
    plantId: record.plant_id,
    plantName: record.plantName,
    species: record.species ?? undefined,
    propType: record.prop_type ?? undefined,
    seedSource: record.seed_source ?? undefined,
    cuttingSource: record.cutting_source ?? undefined,
    propDate: record.prop_date ?? undefined,
    initialCount: record.initial_count ?? undefined,
    currentCount: record.current_count ?? undefined,
    transplantDate: record.transplant_date ?? undefined,
    notes: record.notes ?? undefined,
    zeroCoutNotes: record.zero_count_notes ?? undefined,
  };
}
