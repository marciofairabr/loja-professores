import { existsSync } from 'node:fs';
import type { Express } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { toPublicProduct } from '../../shared/catalog/schema';
import type { AppConfig } from '../config';
import { InvalidFilePathError, resolvePrivatePath } from '../files';
import {
  buildPreviewView,
  selectPreviewFile,
  verifyPreviewToken,
} from '../preview';
import { getRecordById, getRecordBySlug, listPublishedRecords } from '../products';

export interface ProductRouteDeps {
  db: DatabaseSync;
  config: AppConfig;
}

export function registerProductRoutes(app: Express, { db, config }: ProductRouteDeps): void {
  app.get('/api/products', (_req, res) => {
    res.json(listPublishedRecords(db).map(toPublicProduct));
  });

  app.get('/api/products/:slug/preview', (req, res) => {
    const record = getRecordBySlug(db, req.params.slug);
    if (!record || record.status !== 'publicado') {
      return res.status(404).json({ error: 'produto não encontrado' });
    }
    return res.json(buildPreviewView(record, { secret: config.previewSecret }));
  });

  app.get('/api/products/:id/preview.pdf', (req, res) => {
    const record = getRecordById(db, req.params.id);
    if (!record || record.status !== 'publicado') {
      return res.status(404).json({ error: 'produto não encontrado' });
    }
    if (!verifyPreviewToken(record.id, String(req.query.t ?? ''), config.previewSecret)) {
      return res.status(403).json({ error: 'prévia expirada; recarregue a página' });
    }

    const file = selectPreviewFile(record);
    if (!file) return res.status(404).json({ error: 'prévia indisponível' });

    let absolute: string;
    try {
      absolute = resolvePrivatePath(file, { uploadDir: config.uploadDir });
    } catch (error) {
      if (error instanceof InvalidFilePathError) {
        return res.status(400).json({ error: 'caminho inválido' });
      }
      throw error;
    }
    if (!existsSync(absolute)) return res.status(404).json({ error: 'arquivo não encontrado' });

    return res.sendFile(absolute, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'inline',
        'Cache-Control': 'no-store',
      },
    });
  });

  app.get('/api/products/:slug', (req, res) => {
    const record = getRecordBySlug(db, req.params.slug);
    if (!record || record.status !== 'publicado') {
      return res.status(404).json({ error: 'produto não encontrado' });
    }
    return res.json(toPublicProduct(record));
  });
}
