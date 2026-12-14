import { getServerContext } from '../db/bootstrap';
import type { AdminReviewSortOption, SortOption, UserProfile } from '../../src/shared/types';

export function listStorefrontProductsFromParams(params: URLSearchParams) {
  const readArray = (key: string): string[] => {
    const rawValues = params.getAll(key);
    return rawValues
      .flatMap((v) => v.split(','))
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 20);
  };
  const readNumber = (key: string): number | undefined => {
    const raw = params.get(key);
    if (!raw || !raw.trim()) return undefined;
    const number = Number(raw);
    return Number.isFinite(number) ? number : undefined;
  };

  const allowedSorts: SortOption[] = [
    'featured',
    'newest',
    'price_asc',
    'price_desc',
    'rating_desc',
  ];
  const requestedSort = params.get('sort') as SortOption | null;

  const category = (params.get('category') || 'all').trim() || 'all';
  const { productRepo, taxonomyRepo, campaignRepo } = getServerContext();
  const pageData = productRepo.listPaginatedForStorefront({
    search: params.get('search') || '',
    category,
    brands: readArray('brands'),
    minPrice: readNumber('minPrice'),
    maxPrice: readNumber('maxPrice'),
    inStockOnly: params.get('inStockOnly') === 'true',
    discountedOnly: params.get('discountedOnly') === 'true',
    minRating: readNumber('minRating'),
    rams: readArray('rams'),
    storages: readArray('storages'),
    oses: readArray('oses'),
    sort: requestedSort && allowedSorts.includes(requestedSort) ? requestedSort : 'featured',
    page: readNumber('page'),
    pageSize: readNumber('pageSize'),
  });

  const brandsList = taxonomyRepo.listBrands(false);
  const specOptions = taxonomyRepo.listSpecOptions();
  const categoryFacets = productRepo.getStorefrontFacets(category);
  const isAllCategories = category === 'all';

  return {
    products: pageData.items,
    page: pageData.page,
    pageSize: pageData.pageSize,
    total: pageData.total,
    totalPages: pageData.totalPages,
    campaigns: campaignRepo.listActive(),
    categories: taxonomyRepo.listCategories(false),
    brandsList,
    specOptions,
    facets: isAllCategories
      ? {
          brands: Array.from(
            new Set([...brandsList.map((brand) => brand.name), ...categoryFacets.brands])
          ).sort(),
          ramOptions: Array.from(
            new Set([
              ...specOptions
                .filter((option) => option.specType === 'ram')
                .map((option) => option.value),
              ...categoryFacets.ramOptions,
            ])
          ),
          storageOptions: Array.from(
            new Set([
              ...specOptions
                .filter((option) => option.specType === 'storage')
                .map((option) => option.value),
              ...categoryFacets.storageOptions,
            ])
          ),
          osOptions: categoryFacets.osOptions,
        }
      : categoryFacets,
  };
}

export function getProductsByIdsPayload(body: unknown) {
  const rawIds: unknown =
    body && typeof body === 'object' ? (body as Record<string, unknown>).ids : undefined;
  if (!Array.isArray(rawIds) || rawIds.length > 800) {
    return {
      status: 400,
      body: { error: 'فهرست شناسه محصولات نامعتبر یا بیش از حد مجاز است' },
    };
  }

  const ids = Array.from(
    new Set(rawIds.filter((id): id is number => Number.isSafeInteger(id) && id > 0))
  );
  if (ids.length === 0) {
    return { status: 200, body: { products: [] } };
  }

  const { productRepo } = getServerContext();
  return { status: 200, body: { products: productRepo.findManyByIds(ids, false) } };
}

export function getProductSuggestionsPayload(q: string, limit = 7) {
  const clean = q.trim();
  if (clean.length < 2) {
    return { suggestions: [] };
  }
  const { productRepo } = getServerContext();
  return { suggestions: productRepo.suggestActive(clean, limit) };
}

export function getProductDetailApiPayload(slugOrId: string, user: UserProfile | null) {
  const { productRepo, reviewRepo, bookmarkRepo } = getServerContext();
  const product = productRepo.findBySlugOrId(slugOrId);
  if (!product || (!product.isActive && user?.role !== 'admin')) {
    return { status: 404, body: { error: 'محصول مورد نظر یافت نشد' } };
  }

  const reviewsPage = reviewRepo.listPaginatedByProduct(product.id, {
    page: 1,
    pageSize: 5,
    sort: 'newest',
    includeHidden: false,
  });
  const isBookmarked = user ? bookmarkRepo.exists(user.id, product.id) : false;
  const myReview = user ? reviewRepo.findByProductAndUser(product.id, user.id) : null;

  return {
    status: 200,
    body: {
      product,
      reviews: reviewsPage.items,
      reviewsPage,
      isBookmarked,
      myReview,
    },
  };
}

const VALID_REVIEW_SORTS: AdminReviewSortOption[] = [
  'newest',
  'oldest',
  'rating_desc',
  'rating_asc',
];

export function getProductReviewsApiPayload(
  slugOrId: string,
  params: URLSearchParams,
  user: UserProfile | null
) {
  const { productRepo, reviewRepo } = getServerContext();
  const product = productRepo.findBySlugOrId(slugOrId);
  if (!product || (!product.isActive && user?.role !== 'admin')) {
    return { status: 404, body: { error: 'محصول مورد نظر یافت نشد' } };
  }

  const rawPage = Number(params.get('page'));
  const rawPageSize = Number(params.get('pageSize'));
  const rawRating = params.get('rating');
  const parsedRating = rawRating && rawRating.trim() ? Number(rawRating) : null;
  const requestedSort = params.get('sort') as AdminReviewSortOption | null;

  const pageData = reviewRepo.listPaginatedByProduct(product.id, {
    page: Number.isFinite(rawPage) ? rawPage : 1,
    pageSize: Number.isFinite(rawPageSize) ? rawPageSize : 5,
    rating:
      parsedRating !== null &&
      Number.isInteger(parsedRating) &&
      parsedRating >= 1 &&
      parsedRating <= 5
        ? parsedRating
        : null,
    sort: requestedSort && VALID_REVIEW_SORTS.includes(requestedSort) ? requestedSort : 'newest',
    includeHidden: false,
  });

  return { status: 200, body: pageData };
}
