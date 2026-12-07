import type { Express } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { toPublicProduct } from '../../shared/catalog/schema';
import { getRecordBySlug, listPublishedRecords } from '../products';

export interface ProductRouteDeps {
  db: DatabaseSync;
}

export function registerProductRoutes(app: Express, { db }: ProductRouteDeps): void {
  app.get('/api/products', (_req, res) => {
    res.json(listPublishedRecords(db).map(toPublicProduct));
  });

  app.get('/api/products/:slug', (req, res) => {
    const record = getRecordBySlug(db, req.params.slug);
    if (!record || record.status !== 'publicado') {
      return res.status(404).json({ error: 'produto não encontrado' });
    }
    return res.json(toPublicProduct(record));
  });
}
