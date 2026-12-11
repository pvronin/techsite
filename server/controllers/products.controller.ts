import { Router } from 'express';
import { SqliteProductRepository } from '../repositories/product.repository';
import { SqliteReviewRepository } from '../repositories/review.repository';
import { SqliteBookmarkRepository } from '../repositories/bookmark.repository';
import { SqliteTaxonomyRepository } from '../repositories/taxonomy.repository';
import { SqliteCampaignRepository } from '../repositories/campaign.repository';
import type { AuthenticatedRequest } from '../middleware/auth.middleware';

export function createProductsRouter(
  productRepo: SqliteProductRepository,
  reviewRepo: SqliteReviewRepository,
  bookmarkRepo: SqliteBookmarkRepository,
  taxonomyRepo: SqliteTaxonomyRepository,
  campaignRepo: SqliteCampaignRepository
): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const products = productRepo.listAll(false);
    const categories = taxonomyRepo.listCategories(false);
    const brandsList = taxonomyRepo.listBrands(false);
    const specOptions = taxonomyRepo.listSpecOptions();
    const campaigns = campaignRepo.listActive();

    const brands = Array.from(
      new Set([
        ...brandsList.map((b) => b.name),
        ...products.map((p) => p.brand),
      ])
    ).sort();

    const ramOptions = Array.from(
      new Set([
        ...specOptions.filter((s) => s.specType === 'ram').map((s) => s.value),
        ...products.map((p) => p.specs.ram).filter((v): v is string => Boolean(v)),
      ])
    );

    const storageOptions = Array.from(
      new Set([
        ...specOptions.filter((s) => s.specType === 'storage').map((s) => s.value),
        ...products.map((p) => p.specs.storage).filter((v): v is string => Boolean(v)),
      ])
    );

    res.json({
      products,
      campaigns,
      categories,
      brandsList,
      specOptions,
      facets: {
        brands,
        ramOptions,
        storageOptions,
      },
    });
  });

  router.get('/suggest', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const limit = Number(req.query.limit) || 7;
    if (q.length < 2) {
      res.json({ suggestions: [] });
      return;
    }
    const suggestions = productRepo.suggestActive(q, limit);
    res.json({ suggestions });
  });

  router.get('/:slugOrId', (req: AuthenticatedRequest, res) => {
    const product = productRepo.findBySlugOrId(req.params.slugOrId);
    if (!product || (!product.isActive && req.user?.role !== 'admin')) {
      res.status(404).json({ error: 'محصول مورد نظر یافت نشد' });
      return;
    }

    const reviews = reviewRepo.listByProduct(product.id, false);
    const isBookmarked = req.user ? bookmarkRepo.exists(req.user.id, product.id) : false;
    const myReview = req.user ? reviewRepo.findByProductAndUser(product.id, req.user.id) : null;

    res.json({
      product,
      reviews,
      isBookmarked,
      myReview,
    });
  });

  return router;
}
