import { Router } from '../next/mini-router';
import { SqliteProductRepository } from '../repositories/product.repository';
import { SqliteReviewRepository } from '../repositories/review.repository';
import { SqliteBookmarkRepository } from '../repositories/bookmark.repository';
import { SqliteTaxonomyRepository } from '../repositories/taxonomy.repository';
import { SqliteCampaignRepository } from '../repositories/campaign.repository';
import type { AuthenticatedRequest } from '../middleware/auth.middleware';
import type { SortOption } from '../../src/shared/types';

export function createProductsRouter(
  productRepo: SqliteProductRepository,
  reviewRepo: SqliteReviewRepository,
  bookmarkRepo: SqliteBookmarkRepository,
  taxonomyRepo: SqliteTaxonomyRepository,
  campaignRepo: SqliteCampaignRepository
): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const readArray = (value: unknown): string[] => {
      const values = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
      return values
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 20);
    };
    const readNumber = (value: unknown): number | undefined => {
      if (typeof value !== 'string' || !value.trim()) return undefined;
      const number = Number(value);
      return Number.isFinite(number) ? number : undefined;
    };
    const allowedSorts: SortOption[] = ['featured', 'newest', 'price_asc', 'price_desc', 'rating_desc'];
    const requestedSort = typeof req.query.sort === 'string' ? req.query.sort as SortOption : 'featured';
    const pageData = productRepo.listPaginatedForStorefront({
      search: typeof req.query.search === 'string' ? req.query.search : '',
      category: typeof req.query.category === 'string' ? req.query.category : 'all',
      brands: readArray(req.query.brands),
      minPrice: readNumber(req.query.minPrice),
      maxPrice: readNumber(req.query.maxPrice),
      inStockOnly: req.query.inStockOnly === 'true',
      discountedOnly: req.query.discountedOnly === 'true',
      minRating: readNumber(req.query.minRating),
      rams: readArray(req.query.rams),
      storages: readArray(req.query.storages),
      sort: allowedSorts.includes(requestedSort) ? requestedSort : 'featured',
      page: readNumber(req.query.page),
      pageSize: readNumber(req.query.pageSize),
    });
    const brandsList = taxonomyRepo.listBrands(false);
    const specOptions = taxonomyRepo.listSpecOptions();
    const facets = productRepo.getStorefrontFacets();

    res.json({
      products: pageData.items,
      page: pageData.page,
      pageSize: pageData.pageSize,
      total: pageData.total,
      totalPages: pageData.totalPages,
      campaigns: campaignRepo.listActive(),
      categories: taxonomyRepo.listCategories(false),
      brandsList,
      specOptions,
      facets: {
        brands: Array.from(new Set([...brandsList.map((brand) => brand.name), ...facets.brands])).sort(),
        ramOptions: Array.from(new Set([
          ...specOptions.filter((option) => option.specType === 'ram').map((option) => option.value),
          ...facets.ramOptions,
        ])),
        storageOptions: Array.from(new Set([
          ...specOptions.filter((option) => option.specType === 'storage').map((option) => option.value),
          ...facets.storageOptions,
        ])),
      },
    });
  });

  router.post('/by-ids', (req, res) => {
    const rawIds: unknown = req.body?.ids;
    if (!Array.isArray(rawIds) || rawIds.length > 800) {
      res.status(400).json({ error: 'فهرست شناسه محصولات نامعتبر یا بیش از حد مجاز است' });
      return;
    }

    const ids = Array.from(
      new Set(rawIds.filter((id): id is number => Number.isSafeInteger(id) && id > 0))
    );
    if (ids.length === 0) {
      res.json({ products: [] });
      return;
    }

    res.json({ products: productRepo.findManyByIds(ids, false) });
  });

  router.get('/homepage', (_req, res) => {
    const discounted = productRepo.listPaginatedForStorefront({
      discountedOnly: true, sort: 'featured', page: 1, pageSize: 8,
    });
    const featured = productRepo.listPaginatedForStorefront({
      featuredOnly: true, sort: 'featured', page: 1, pageSize: 8,
    });
    const fallback = productRepo.listPaginatedForStorefront({
      sort: 'featured', page: 1, pageSize: 8,
    });

    const showcaseById = new Map<number, (typeof discounted.items)[number]>();
    for (const product of [...discounted.items, ...featured.items]) {
      showcaseById.set(product.id, product);
    }
    const featuredOrDiscounted = Array.from(showcaseById.values()).slice(0, 8);
    const showcase = featuredOrDiscounted.length > 0 ? featuredOrDiscounted : fallback.items;

    const laptops = productRepo.listPaginatedForStorefront({ category: 'laptop', sort: 'featured', page: 1, pageSize: 12 });
    const mobiles = productRepo.listPaginatedForStorefront({ category: 'mobile', sort: 'featured', page: 1, pageSize: 12 });
    const accessories = productRepo.listPaginatedForStorefront({ category: 'accessory', sort: 'featured', page: 1, pageSize: 12 });

    res.json({
      featuredOrDiscounted: showcase,
      laptopProducts: laptops.items,
      mobileProducts: mobiles.items,
      accessoryProducts: accessories.items,
      categoryTotals: {
        laptop: laptops.total,
        mobile: mobiles.total,
        accessory: accessories.total,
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
