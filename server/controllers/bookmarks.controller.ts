import { Router } from 'express';
import { SqliteBookmarkRepository } from '../repositories/bookmark.repository';
import { SqliteProductRepository } from '../repositories/product.repository';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';

export function createBookmarksRouter(
  bookmarkRepo: SqliteBookmarkRepository,
  productRepo: SqliteProductRepository
): Router {
  const router = Router();

  router.use(requireAuth);

  router.get('/', (req: AuthenticatedRequest, res) => {
    const userId = req.user!.id;
    const productIds = bookmarkRepo.listProductIdsByUser(userId);
    const allProducts = productRepo.listAll(false);
    const idSet = new Set(productIds);
    const products = allProducts.filter((p) => idSet.has(p.id));
    res.json({ productIds, products });
  });

  router.post('/:productId', (req: AuthenticatedRequest, res) => {
    const productId = Number(req.params.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'شناسه محصول نامعتبر است' });
      return;
    }

    const product = productRepo.findById(productId);
    if (!product || !product.isActive) {
      res.status(404).json({ error: 'محصول یافت نشد' });
      return;
    }

    bookmarkRepo.add(req.user!.id, productId);
    const productIds = bookmarkRepo.listProductIdsByUser(req.user!.id);
    res.status(201).json({ productIds, bookmarked: true });
  });

  router.delete('/:productId', (req: AuthenticatedRequest, res) => {
    const productId = Number(req.params.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'شناسه محصول نامعتبر است' });
      return;
    }

    bookmarkRepo.remove(req.user!.id, productId);
    const productIds = bookmarkRepo.listProductIdsByUser(req.user!.id);
    res.json({ productIds, bookmarked: false });
  });

  return router;
}
