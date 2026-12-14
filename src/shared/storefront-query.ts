import type { ProductFilters, SortOption } from './types';

export const DEFAULT_STOREFRONT_FILTERS: ProductFilters = {
  search: '',
  category: 'all',
  brands: [],
  minPrice: null,
  maxPrice: null,
  inStockOnly: false,
  discountedOnly: false,
  minRating: 0,
  rams: [],
  storages: [],
  oses: [],
  sort: 'featured',
};

const VALID_SORTS = new Set<SortOption>([
  'featured',
  'newest',
  'price_asc',
  'price_desc',
  'rating_desc',
]);

type RawParamValue = string | string[] | undefined;

function readFirst(val: RawParamValue): string {
  if (Array.isArray(val)) return val[0]?.trim() || '';
  return typeof val === 'string' ? val.trim() : '';
}

function readCsvList(val: RawParamValue): string[] {
  const parts = Array.isArray(val) ? val : typeof val === 'string' ? [val] : [];
  return Array.from(
    new Set(
      parts
        .flatMap((item) => item.split(','))
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
}

function parseNonNegNumber(raw: string): number | null {
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

function parseBooleanFlag(raw: string): boolean {
  return raw === 'true' || raw === '1';
}

export function parseStorefrontSearchParams(
  params: URLSearchParams | Record<string, RawParamValue>,
  categorySlug = 'all'
): { filters: ProductFilters; page: number } {
  const getVal = (key: string): RawParamValue => {
    if (params instanceof URLSearchParams) {
      const all = params.getAll(key);
      if (all.length === 0) return undefined;
      return all.length === 1 ? all[0] : all;
    }
    return params[key];
  };

  const search = readFirst(getVal('q'));
  const brands = readCsvList(getVal('brands'));
  const rams = readCsvList(getVal('rams'));
  const storages = readCsvList(getVal('storages'));
  const oses = readCsvList(getVal('oses'));
  const minPrice = parseNonNegNumber(readFirst(getVal('minPrice')));
  const maxPrice = parseNonNegNumber(readFirst(getVal('maxPrice')));
  const inStockOnly =
    parseBooleanFlag(readFirst(getVal('inStock'))) ||
    parseBooleanFlag(readFirst(getVal('inStockOnly')));
  const discountedOnly =
    parseBooleanFlag(readFirst(getVal('discounted'))) ||
    parseBooleanFlag(readFirst(getVal('discountedOnly')));

  const rawMinRating = Number(readFirst(getVal('minRating')) || '0');
  const minRating =
    Number.isFinite(rawMinRating) && rawMinRating >= 0 && rawMinRating <= 5 ? rawMinRating : 0;

  const rawSort = readFirst(getVal('sort')) as SortOption;
  const sort: SortOption = VALID_SORTS.has(rawSort) ? rawSort : 'featured';

  const rawPage = Number(readFirst(getVal('page')) || '1');
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  return {
    filters: {
      search,
      category: categorySlug || 'all',
      brands,
      minPrice,
      maxPrice,
      inStockOnly,
      discountedOnly,
      minRating,
      rams,
      storages,
      oses,
      sort,
    },
    page,
  };
}

export function serializeStorefrontSearchParams(
  filters: ProductFilters,
  page: number
): URLSearchParams {
  const qs = new URLSearchParams();
  const cleanSearch = filters.search.trim();
  if (cleanSearch) qs.set('q', cleanSearch);
  if (filters.brands.length > 0) qs.set('brands', filters.brands.join(','));
  if (filters.rams.length > 0) qs.set('rams', filters.rams.join(','));
  if (filters.storages.length > 0) qs.set('storages', filters.storages.join(','));
  if (filters.oses.length > 0) qs.set('oses', filters.oses.join(','));
  if (filters.minPrice !== null) qs.set('minPrice', String(filters.minPrice));
  if (filters.maxPrice !== null) qs.set('maxPrice', String(filters.maxPrice));
  if (filters.inStockOnly) qs.set('inStock', 'true');
  if (filters.discountedOnly) qs.set('discounted', 'true');
  if (filters.minRating > 0) qs.set('minRating', String(filters.minRating));
  if (filters.sort !== 'featured') qs.set('sort', filters.sort);
  if (page > 1) qs.set('page', String(page));
  return qs;
}

export function serializeStorefrontQueryKey(filters: ProductFilters, page: number): string {
  return `${filters.category}::${serializeStorefrontSearchParams(filters, page).toString()}`;
}
