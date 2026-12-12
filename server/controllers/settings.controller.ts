import { Router } from '../next/mini-router';
import { SqliteSettingsRepository } from '../repositories/settings.repository';

export function createSettingsRouter(settingsRepo: SqliteSettingsRepository): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json({ settings: settingsRepo.getSettings() });
  });

  return router;
}
