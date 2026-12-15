import { cache } from 'react';
import { getPublicOrigin } from '../config/env';
import { getServerContext } from '../db/bootstrap';
import { getCachedValue } from '../utils/cache';
import { STOREFRONT_PAGE_SIZE, formatCountdownParts } from '../../src/shared/catalog';
import { parseStorefrontSearchParams } from '../../src/shared/storefront-query';
import type {
  BrandItem,
  CategoryItem,
  FlashCampaign,
  HeroBanner,
  PaginatedResult,
  Product,
  ProductFilters,
  Review,
  SpecOption,
  StoreSettings,
  StorefrontFacets,
  StorefrontProductsQuery,
} from '../../src/shared/types';

export interface StoreBootstrapData {
  settings: StoreSettings;
  categories: CategoryItem[];
  brandsList: BrandItem[];
  specOptions: SpecOption[];
  facets: StorefrontFacets;
  campaigns: FlashCampaign[];
  banners: HeroBanner[];
  hasAdmin: boolean;
}

export interface HomepageData {
  featuredOrDiscounted: Product[];
  laptopProducts: Product[];
  mobileProducts: Product[];
  accessoryProducts: Product[];
  categoryTotals: Record<string, number>;
}

export interface DealsPageData {
  campaigns: FlashCampaign[];
  campaignProducts: Product[];
  discountedProducts: Product[];
}

export interface StorefrontRouteData {
  filters: ProductFilters;
  facets: StorefrontFacets;
  initialPagedProducts: PaginatedResult<Product>;
  collectionJsonLd: Record<string, unknown>;
}

export const getPublicBootstrapData = cache((): StoreBootstrapData => {
  const cached = getCachedValue('bootstrap', 15_000, () => {
    const { settingsRepo, taxonomyRepo, productRepo, campaignRepo, bannerRepo } =
      getServerContext();
    const settings = settingsRepo.getSettings();
    const categories = taxonomyRepo.listCategories(false);
    const brandsList = taxonomyRepo.listBrands(false);
    const specOptions = taxonomyRepo.listSpecOptions();
    const rawFacets = productRepo.getStorefrontFacets();
    const campaigns = campaignRepo.listActive();
    const banners = bannerRepo.listActive();

    return {
      settings,
      categories,
      brandsList,
      specOptions,
      facets: {
        brands: Array.from(new Set([...brandsList.map((b) => b.name), ...rawFacets.brands])).sort(),
        ramOptions: Array.from(
          new Set([
            ...specOptions.filter((o) => o.specType === 'ram').map((o) => o.value),
            ...rawFacets.ramOptions,
          ])
        ),
        storageOptions: Array.from(
          new Set([
            ...specOptions.filter((o) => o.specType === 'storage').map((o) => o.value),
            ...rawFacets.storageOptions,
          ])
        ),
        osOptions: rawFacets.osOptions,
      },
      campaigns,
      banners,
    };
  });

  return {
    ...cached,
    hasAdmin: getServerContext().userRepo.countAdmins() > 0,
  };
});

export const getHomepageData = cache((): HomepageData => {
  return getCachedValue('homepage', 15_000, () => {
    const { productRepo } = getServerContext();
    const discounted = productRepo.listPaginatedForStorefront({
      discountedOnly: true,
      sort: 'featured',
      page: 1,
      pageSize: 8,
    });
    const featured = productRepo.listPaginatedForStorefront({
      featuredOnly: true,
      sort: 'featured',
      page: 1,
      pageSize: 8,
    });
    const fallback = productRepo.listPaginatedForStorefront({
      sort: 'featured',
      page: 1,
      pageSize: 8,
    });

    const showcaseById = new Map<number, Product>();
    for (const product of [...discounted.items, ...featured.items]) {
      showcaseById.set(product.id, product);
    }
    const featuredOrDiscounted = Array.from(showcaseById.values()).slice(0, 8);
    const showcase = featuredOrDiscounted.length > 0 ? featuredOrDiscounted : fallback.items;

    const laptops = productRepo.listPaginatedForStorefront({
      category: 'laptop',
      sort: 'featured',
      page: 1,
      pageSize: 12,
    });
    const mobiles = productRepo.listPaginatedForStorefront({
      category: 'mobile',
      sort: 'featured',
      page: 1,
      pageSize: 12,
    });
    const accessories = productRepo.listPaginatedForStorefront({
      category: 'accessory',
      sort: 'featured',
      page: 1,
      pageSize: 12,
    });

    return {
      featuredOrDiscounted: showcase,
      laptopProducts: laptops.items,
      mobileProducts: mobiles.items,
      accessoryProducts: accessories.items,
      categoryTotals: {
        laptop: laptops.total,
        mobile: mobiles.total,
        accessory: accessories.total,
      },
    };
  });
});

export function getLiveHomepageCampaignProducts(
  campaigns: FlashCampaign[],
  now = Date.now()
): Product[] {
  const liveCampaign =
    campaigns.find(
      (c) =>
        c.isActive &&
        new Date(c.startsAt).getTime() <= now &&
        !formatCountdownParts(c.endsAt, now).expired &&
        c.items.length > 0
    ) || null;

  if (!liveCampaign) return [];
  const campaignIds = Array.from(new Set(liveCampaign.items.map((item) => item.productId)));
  if (campaignIds.length === 0) return [];
  return getServerContext().productRepo.findManyByIds(campaignIds, false);
}

export function getCatalogListingData(query: StorefrontProductsQuery): PaginatedResult<Product> {
  const { productRepo } = getServerContext();
  return productRepo.listPaginatedForStorefront(query);
}

export const getStorefrontRouteData = cache(
  (options: {
    categorySlug: string;
    searchParams: Record<string, string | string[] | undefined>;
    pageName: string;
    description: string;
    routePath: string;
  }): StorefrontRouteData => {
    const { filters, page } = parseStorefrontSearchParams(
      options.searchParams,
      options.categorySlug
    );
    const initialPagedProducts = getCatalogListingData({
      search: filters.search,
      category: options.categorySlug,
      brands: filters.brands,
      minPrice: filters.minPrice,
      maxPrice: filters.maxPrice,
      inStockOnly: filters.inStockOnly,
      discountedOnly: filters.discountedOnly,
      minRating: filters.minRating,
      rams: filters.rams,
      storages: filters.storages,
      oses: filters.oses,
      sort: filters.sort,
      page,
      pageSize: STOREFRONT_PAGE_SIZE,
    });

    const isAll = !options.categorySlug || options.categorySlug === 'all';
    const facets = isAll
      ? getPublicBootstrapData().facets
      : getServerContext().productRepo.getStorefrontFacets(options.categorySlug);

    const origin = getPublicOrigin();
    return {
      filters,
      facets,
      initialPagedProducts,
      collectionJsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: options.pageName,
        description: options.description,
        url: `${origin}${options.routePath}`,
      },
    };
  }
);

export const getProductDetailData = cache(
  (
    slugOrId: string,
    reviewsPageSize = 5
  ): { product: Product; reviews: Review[]; reviewsPage: PaginatedResult<Review> } | null => {
    const { productRepo, reviewRepo } = getServerContext();
    const product = productRepo.findBySlugOrId(slugOrId);
    if (!product || !product.isActive) return null;
    const reviewsPage = reviewRepo.listPaginatedByProduct(product.id, {
      page: 1,
      pageSize: reviewsPageSize,
      sort: 'newest',
      includeHidden: false,
    });
    return { product, reviews: reviewsPage.items, reviewsPage };
  }
);

export const getDealsPageData = cache((): DealsPageData => {
  return getCachedValue('deals', 15_000, () => {
    const { campaignRepo, productRepo } = getServerContext();
    const campaigns = campaignRepo.listActive();
    const ids = Array.from(
      new Set(campaigns.flatMap((c) => c.items.map((item) => item.productId)))
    );
    const campaignProducts = ids.length > 0 ? productRepo.findManyByIds(ids, false) : [];
    const discounted = productRepo.listPaginatedForStorefront({
      discountedOnly: true,
      page: 1,
      pageSize: 48,
      sort: 'price_asc',
    });
    return {
      campaigns,
      campaignProducts,
      discountedProducts: discounted.items,
    };
  });
});

export const getComparePageData = cache((): Product[] => {
  return getCachedValue('compare-selector', 15_000, () => {
    const { productRepo } = getServerContext();
    return productRepo.listPaginatedForStorefront({
      sort: 'featured',
      page: 1,
      pageSize: 48,
    }).items;
  });
});

export const getSitemapData = cache((): { categories: CategoryItem[]; products: Product[] } => {
  return getCachedValue('sitemap', 30_000, () => {
    const { taxonomyRepo, productRepo } = getServerContext();
    return {
      categories: taxonomyRepo.listCategories(false),
      products: productRepo.listAll(false),
    };
  });
});
