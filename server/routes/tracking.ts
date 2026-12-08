import type { Express } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { buildPublicTracking, getTrackingSettings } from '../tracking';

interface TrackingDeps {
  db: DatabaseSync;
}

export function registerTrackingRoutes(app: Express, { db }: TrackingDeps): void {
  app.get('/api/tracking', (_req, res) => {
    res.json(buildPublicTracking(getTrackingSettings(db)));
  });
}
