import { Router } from '../next/mini-router';
import { SqliteReviewRepository } from '../repositories/review.repository';
import { SqliteProductRepository } from '../repositories/product.repository';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';
import { validateReviewInput } from '../../src/shared/validators';

export function createReviewsRouter(
  reviewRepo: SqliteReviewRepository,
  productRepo: SqliteProductRepository
): Router {
  const router = Router();

  router.post('/products/:productId/reviews', requireAuth, (req: AuthenticatedRequest, res) => {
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

    const existing = reviewRepo.findByProductAndUser(productId, req.user!.id);
    if (existing) {
      res.status(409).json({
        error:
          'شما قبلاً برای این محصول نظر و امتیاز ثبت کرده‌اید. می‌توانید نظر فعلی خود را ویرایش کنید.',
      });
      return;
    }

    const validation = validateReviewInput(req.body || {});
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const review = reviewRepo.create({
      productId,
      userId: req.user!.id,
      ...validation.normalized,
    });

    productRepo.recalculateRating(productId);
    const updatedProduct = productRepo.findById(productId);
    const reviews = reviewRepo.listByProduct(productId, false);

    res.status(201).json({
      review,
      product: updatedProduct,
      reviews,
      message: 'دیدگاه شما ثبت شد و پس از تایید مدیریت در سایت منتشر خواهد شد.',
    });
  });

  router.put('/products/:productId/reviews', requireAuth, (req: AuthenticatedRequest, res) => {
    const productId = Number(req.params.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'شناسه محصول نامعتبر است' });
      return;
    }

    const existing = reviewRepo.findByProductAndUser(productId, req.user!.id);
    if (!existing) {
      res.status(404).json({ error: 'نظری برای ویرایش یافت نشد' });
      return;
    }

    const validation = validateReviewInput(req.body || {});
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const review = reviewRepo.update(existing.id, validation.normalized);
    productRepo.recalculateRating(productId);
    const updatedProduct = productRepo.findById(productId);
    const reviews = reviewRepo.listByProduct(productId, false);

    res.json({
      review,
      product: updatedProduct,
      reviews,
      message: 'ویرایش دیدگاه شما ثبت شد و پس از بررسی مدیریت منتشر می‌شود.',
    });
  });

  router.delete('/products/:productId/reviews', requireAuth, (req: AuthenticatedRequest, res) => {
    const productId = Number(req.params.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'شناسه محصول نامعتبر است' });
      return;
    }

    const existing = reviewRepo.findByProductAndUser(productId, req.user!.id);
    if (!existing) {
      res.status(404).json({ error: 'نظری یافت نشد' });
      return;
    }

    reviewRepo.delete(existing.id);
    productRepo.recalculateRating(productId);
    const updatedProduct = productRepo.findById(productId);
    const reviews = reviewRepo.listByProduct(productId, false);

    res.json({ ok: true, product: updatedProduct, reviews });
  });

  return router;
}
