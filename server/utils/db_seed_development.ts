import Database from 'better-sqlite3';

const seedPlantData = (db: Database.Database, adminUserId: number) => {
  const creator = db.prepare('SELECT id FROM users WHERE id = ?').get(adminUserId);
  if (!creator) {
    throw new Error('Cannot seed plants: the requested creator does not exist');
  }

  // Sample taxonomy data (Family -> Genus -> Species hierarchy)
  const taxonomyData = [
    {
      family: 'Araceae',
      genera: [
        {
          name: 'Monstera',
          species: [
            { name: 'Monstera deliciosa', commonName: 'Swiss Cheese Plant' },
            { name: 'Monstera adansonii', commonName: 'Monstera Monkey Mask' },
          ],
        },
        {
          name: 'Epipremnum',
          species: [
            { name: 'Epipremnum aureum', commonName: 'Golden Pothos' },
            { name: 'Epipremnum pinnatum', commonName: 'Devils Ivy' },
          ],
        },
        {
          name: 'Spathiphyllum',
          species: [{ name: 'Spathiphyllum wallisii', commonName: 'Peace Lily' }],
        },
      ],
    },
    {
      family: 'Asparagaceae',
      genera: [
        {
          name: 'Sansevieria',
          species: [
            { name: 'Sansevieria trifasciata', commonName: 'Snake Plant' },
            { name: 'Sansevieria cylindrica', commonName: 'Cylindrical Snake Plant' },
          ],
        },
      ],
    },
    {
      family: 'Araliaceae',
      genera: [
        {
          name: 'Zamioculcas',
          species: [{ name: 'Zamioculcas zamiifolia', commonName: 'ZZ Plant' }],
        },
      ],
    },
  ];

  // Clear sample data in dependency order.
  db.exec(`
    DELETE FROM market_price;
    DELETE FROM plant_propagation;
    DELETE FROM plant_inventory;
    DELETE FROM care_schedules;
    DELETE FROM care_logs;
    DELETE FROM personal_plants;
    DELETE FROM plant_photos;
    DELETE FROM plants;
    DELETE FROM plant_species;
    DELETE FROM plant_genus;
    DELETE FROM plant_family;
  `);

  console.log('Cleared existing taxonomy data');

  // Insert taxonomy data with proper relationships
  const familyInsert = db.prepare('INSERT INTO plant_family (name) VALUES (?)');
  const genusInsert = db.prepare('INSERT INTO plant_genus (name, family_id) VALUES (?, ?)');
  const speciesInsert = db.prepare('INSERT INTO plant_species (name, genus_id, common_name) VALUES (?, ?, ?)');

  let familyCount = 0;
  let genusCount = 0;
  let speciesCount = 0;

  taxonomyData.forEach((familyData) => {
    // Insert family
    const familyResult = familyInsert.run(familyData.family);
    const familyId = familyResult.lastInsertRowid as number;
    familyCount++;

    familyData.genera.forEach((genusData) => {
      // Insert genus with family reference
      const genusResult = genusInsert.run(genusData.name, familyId);
      const genusId = genusResult.lastInsertRowid as number;
      genusCount++;

      genusData.species.forEach((speciesData) => {
        // Insert species with genus reference
        speciesInsert.run(speciesData.name, genusId, speciesData.commonName);
        speciesCount++;
      });
    });
  });

  console.log(`Added ${familyCount} plant families`);
  console.log(`Added ${genusCount} plant genera`);
  console.log(`Added ${speciesCount} plant species`);

  // Add sample plants for the admin user with proper taxonomy references
  const samplePlants = [
    {
      name: 'My Monstera',
      species: 'Monstera deliciosa',
      family: 'Araceae',
      genus: 'Monstera',
      notes: 'Large specimen in the living room corner',
      is_favorite: true,
      can_sell: false,
      is_personal: true,
    },
    {
      name: 'Golden Pothos on Bookshelf',
      species: 'Epipremnum aureum',
      family: 'Araceae',
      genus: 'Epipremnum',
      notes: 'Trailing vine plant on the bookshelf',
      is_favorite: false,
      can_sell: true,
      is_personal: true,
    },
    {
      name: 'Snake Plant Collection',
      species: 'Sansevieria trifasciata',
      family: 'Asparagaceae',
      genus: 'Sansevieria',
      notes: 'Hardy plant in the bedroom',
      is_favorite: false,
      can_sell: false,
      is_personal: true,
    },
  ];

  const plantInsert = db.prepare(`
      INSERT INTO plants (
        user_id, name, species_id, family_id, genus_id, 
        notes, is_favorite, can_sell, is_personal, acquired_date
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

  let plantCount = 0;

  samplePlants.forEach((plant) => {
    try {
      // Get the taxonomy IDs
      const speciesRow = db.prepare('SELECT id FROM plant_species WHERE name = ?').get(plant.species) as
        | { id: number }
        | undefined;
      const genusRow = db.prepare('SELECT id FROM plant_genus WHERE name = ?').get(plant.genus) as
        | { id: number }
        | undefined;
      const familyRow = db.prepare('SELECT id FROM plant_family WHERE name = ?').get(plant.family) as
        | { id: number }
        | undefined;

      console.log(`Processing plant: ${plant.name}`);
      console.log(`  Species "${plant.species}": ${speciesRow ? speciesRow.id : 'NOT FOUND'}`);
      console.log(`  Genus "${plant.genus}": ${genusRow ? genusRow.id : 'NOT FOUND'}`);
      console.log(`  Family "${plant.family}": ${familyRow ? familyRow.id : 'NOT FOUND'}`);
      console.log(`  Admin user ID: ${adminUserId}`);

      if (speciesRow && genusRow && familyRow) {
        plantInsert.run(
          adminUserId,
          plant.name,
          speciesRow.id,
          familyRow.id,
          genusRow.id,
          plant.notes,
          plant.is_favorite ? 1 : 0,
          plant.can_sell ? 1 : 0,
          plant.is_personal ? 1 : 0,
          new Date().toISOString().split('T')[0] // Today's date
        );
        plantCount++;
        console.log(`  ✓ Successfully inserted plant: ${plant.name}`);
      } else {
        console.log(`  ✗ Skipped plant due to missing taxonomy data: ${plant.name}`);
      }
    } catch (error) {
      console.error(`Error inserting plant "${plant.name}":`, error);
      console.error(`Plant data:`, plant);
    }
  });

  console.log(`Added ${plantCount} sample plants`);

  // Sample care tips (updated to match actual species names)
  const careTips = [
    {
      species: 'Monstera deliciosa',
      tip: 'Thrives in bright, indirect light. Water when top inch of soil is dry.',
      source: 'Plant Care Guide',
    },
    {
      species: 'Monstera deliciosa',
      tip: 'Benefits from monthly fertilizing during growing season.',
      source: 'Plant Care Guide',
    },
    {
      species: 'Sansevieria trifasciata',
      tip: 'Tolerates low light but prefers bright indirect light. Let soil dry completely before watering.',
      source: 'Plant Care Guide',
    },
    {
      species: 'Sansevieria trifasciata',
      tip: 'Only needs fertilizing 2-3 times a year.',
      source: 'Plant Care Guide',
    },
    {
      species: 'Epipremnum aureum',
      tip: 'Adaptable to various light conditions. Water when top 1-2 inches of soil are dry.',
      source: 'Plant Care Guide',
    },
    {
      species: 'Epipremnum aureum',
      tip: 'Can be propagated easily in water from stem cuttings.',
      source: 'Plant Care Guide',
    },
    {
      species: 'Spathiphyllum wallisii',
      tip: 'Prefers low to medium indirect light. Water when leaves start to droop slightly.',
      source: 'Plant Care Guide',
    },
    {
      species: 'Spathiphyllum wallisii',
      tip: 'Enjoys high humidity. Regular misting is beneficial.',
      source: 'Plant Care Guide',
    },
    {
      species: 'Zamioculcas zamiifolia',
      tip: 'Thrives in low to bright indirect light. Let soil dry out between waterings.',
      source: 'Plant Care Guide',
    },
    {
      species: 'Zamioculcas zamiifolia',
      tip: 'Extremely drought tolerant. Better to underwater than overwater.',
      source: 'Plant Care Guide',
    },
  ];

  // Clear existing care tips to prevent duplicates
  const existingTipsCount = db.prepare('SELECT COUNT(*) as count FROM care_tips').get() as { count: number };
  if (existingTipsCount.count > 0) {
    db.prepare('DELETE FROM care_tips').run();
    console.log(`Cleared ${existingTipsCount.count} existing care tips`);
  }

  // Insert care tips
  const tipInsert = db.prepare('INSERT INTO care_tips (species, tip, source) VALUES (?, ?, ?)');
  let tipCount = 0;

  careTips.forEach((tip) => {
    tipInsert.run(tip.species, tip.tip, tip.source);
    tipCount++;
  });

  console.log(`Added ${tipCount} sample care tips`);

  console.log('Database reset completed successfully!');
};

export { seedPlantData };
