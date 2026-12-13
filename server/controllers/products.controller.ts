import { Router } from '../next/mini-router';
import { SqliteProductRepository } from '../repositories/product.repository';
import { SqliteReviewRepository } from '../repositories/review.repository';
import { SqliteBookmarkRepository } from '../repositories/bookmark.repository';
import { SqliteTaxonomyRepository } from '../repositories/taxonomy.repository';
import { SqliteCampaignRepository } from '../repositories/campaign.repository';
import type { AuthenticatedRequest } from '../middleware/auth.middleware';
import { getHomepageData } from '../services/storefront-data';
import {
  getProductDetailApiPayload,
  getProductReviewsApiPayload,
  getProductsByIdsPayload,
  getProductSuggestionsPayload,
  listStorefrontProductsFromParams,
} from '../services/products-service';

function toUrlSearchParams(query: Record<string, string | string[] | undefined>): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        if (typeof item === 'string') params.append(key, item);
      }
    } else if (typeof value === 'string') {
      params.set(key, value);
    }
  }
  return params;
}

export function createProductsRouter(
  _productRepo: SqliteProductRepository,
  _reviewRepo: SqliteReviewRepository,
  _bookmarkRepo: SqliteBookmarkRepository,
  _taxonomyRepo: SqliteTaxonomyRepository,
  _campaignRepo: SqliteCampaignRepository
): Router {
  const router = Router();

  router.get('/', (req, res) => {
    res.json(listStorefrontProductsFromParams(toUrlSearchParams(req.query)));
  });

  router.post('/by-ids', (req, res) => {
    const result = getProductsByIdsPayload(req.body);
    res.status(result.status).json(result.body);
  });

  router.get('/homepage', (_req, res) => {
    res.json(getHomepageData());
  });

  router.get('/suggest', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const limit = Number(req.query.limit) || 7;
    res.json(getProductSuggestionsPayload(q, limit));
  });

  router.get('/:slugOrId/reviews', (req: AuthenticatedRequest, res) => {
    const result = getProductReviewsApiPayload(
      req.params.slugOrId,
      toUrlSearchParams(req.query),
      req.user ?? null
    );
    res.status(result.status).json(result.body);
  });

  router.get('/:slugOrId', (req: AuthenticatedRequest, res) => {
    const result = getProductDetailApiPayload(req.params.slugOrId, req.user ?? null);
    res.status(result.status).json(result.body);
  });

  return router;
}
