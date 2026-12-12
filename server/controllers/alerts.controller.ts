import { Router } from '../next/mini-router';
import { SqliteAlertRepository } from '../repositories/alert.repository';
import { SqliteProductRepository } from '../repositories/product.repository';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';

export function createAlertsRouter(
  alertRepo: SqliteAlertRepository,
  productRepo: SqliteProductRepository
): Router {
  const router = Router();

  router.get('/alerts', requireAuth, (req: AuthenticatedRequest, res) => {
    const alerts = alertRepo.listByUser(req.user!.id);
    res.json({ alerts });
  });

  router.patch('/alerts/read', requireAuth, (req: AuthenticatedRequest, res) => {
    const rawId = req.body?.alertId;
    const alertId =
      rawId !== undefined && Number.isInteger(Number(rawId)) && Number(rawId) > 0
        ? Number(rawId)
        : undefined;
    alertRepo.markRead(req.user!.id, alertId);
    res.json({ alerts: alertRepo.listByUser(req.user!.id) });
  });

  router.post('/products/:productId/notify', requireAuth, (req: AuthenticatedRequest, res) => {
    const productId = Number(req.params.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'شناسه محصول نامعتبر است' });
      return;
    }

    const product = productRepo.findById(productId);
    if (!product || !product.isActive) {
      res.status(404).json({ error: 'محصول مورد نظر یافت نشد' });
      return;
    }

    if (product.stock > 0) {
      res.status(400).json({ error: 'این کالا هم‌اکنون موجود است و نیاز به اطلاع‌رسانی ندارد' });
      return;
    }

    alertRepo.subscribe(req.user!.id, productId);
    res.status(201).json({
      subscribed: true,
      alerts: alertRepo.listByUser(req.user!.id),
    });
  });

  router.delete('/products/:productId/notify', requireAuth, (req: AuthenticatedRequest, res) => {
    const productId = Number(req.params.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'شناسه محصول نامعتبر است' });
      return;
    }

    alertRepo.unsubscribe(req.user!.id, productId);
    res.json({
      subscribed: false,
      alerts: alertRepo.listByUser(req.user!.id),
    });
  });

  return router;
}
