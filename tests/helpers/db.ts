import type { DatabaseSync } from 'node:sqlite';
import { createDatabase, migrate } from '../../server/db';
import { seedCatalog } from '../../server/products';

export function createTestDb(): DatabaseSync {
  const db = createDatabase(':memory:');
  migrate(db);
  seedCatalog(db);
  return db;
}
