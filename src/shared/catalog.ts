import type { Coupon, DeliveryMethod, Product, ProductFilters, StoreSettings } from './types';

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: 'آواتک',
  announcementText: 'تخفیف ۵۰٪ هزینه ارسال برای مشهد و نیشابور · امکان خرید حضوری بدون هزینه ارسال',
  freeShippingThreshold: 30000000,
  shippingFee: 250000,
  defaultLocale: 'fa',
  enabledLocales: ['fa', 'en'],
  allowRegistration: true,
};

export interface CityOption {
  value: string;
  fa: string;
  en: string;
}

export const IRAN_CITIES: CityOption[] = [
  { value: 'تهران', fa: 'تهران', en: 'Tehran' },
  { value: 'مشهد', fa: 'مشهد (۵۰٪ تخفیف ارسال)', en: 'Mashhad (50% Off Shipping)' },
  { value: 'نیشابور', fa: 'نیشابور (۵۰٪ تخفیف ارسال)', en: 'Neyshabur (50% Off Shipping)' },
  { value: 'اصفهان', fa: 'اصفهان', en: 'Isfahan' },
  { value: 'شیراز', fa: 'شیراز', en: 'Shiraz' },
  { value: 'تبریز', fa: 'تبریز', en: 'Tabriz' },
  { value: 'کرج', fa: 'کرج', en: 'Karaj' },
  { value: 'قم', fa: 'قم', en: 'Qom' },
  { value: 'اهواز', fa: 'اهواز', en: 'Ahvaz' },
  { value: 'کرمانشاه', fa: 'کرمانشاه', en: 'Kermanshah' },
  { value: 'ارومیه', fa: 'ارومیه', en: 'Urmia' },
  { value: 'رشت', fa: 'رشت', en: 'Rasht' },
  { value: 'کرمان', fa: 'کرمان', en: 'Kerman' },
  { value: 'یزد', fa: 'یزد', en: 'Yazd' },
  { value: 'همدان', fa: 'همدان', en: 'Hamedan' },
  { value: 'زاهدان', fa: 'زاهدان', en: 'Zahedan' },
  { value: 'بندرعباس', fa: 'بندرعباس', en: 'Bandar Abbas' },
  { value: 'اردبیل', fa: 'اردبیل', en: 'Ardabil' },
  { value: 'اراک', fa: 'اراک', en: 'Arak' },
  { value: 'ساری', fa: 'ساری', en: 'Sari' },
  { value: 'گرگان', fa: 'گرگان', en: 'Gorgan' },
  { value: 'قزوین', fa: 'قزوین', en: 'Qazvin' },
  { value: 'بجنورد', fa: 'بجنورد', en: 'Bojnord' },
  { value: 'بیرجند', fa: 'بیرجند', en: 'Birjand' },
  { value: 'سبزوار', fa: 'سبزوار', en: 'Sabzevar' },
];

export const HALF_SHIPPING_CITIES = new Set(['مشهد', 'نیشابور', 'mashhad', 'neyshabur']);

export function isHalfShippingCity(city: string): boolean {
  const clean = (city || '').trim().toLowerCase();
  return HALF_SHIPPING_CITIES.has(clean);
}

export function getEffectivePrice(
  product: Pick<Product, 'price' | 'discountPrice' | 'flashSale'>
): number {
  const candidates = [product.price];
  if (
    product.discountPrice !== null &&
    product.discountPrice > 0 &&
    product.discountPrice < product.price
  ) {
    candidates.push(product.discountPrice);
  }
  if (
    product.flashSale &&
    product.flashSale.flashPrice > 0 &&
    product.flashSale.flashPrice < product.price
  ) {
    candidates.push(product.flashSale.flashPrice);
  }
  return Math.min(...candidates);
}

export function calculateDiscountPercent(price: number, discountPrice: number | null): number {
  if (discountPrice === null || discountPrice <= 0 || discountPrice >= price || price <= 0) {
    return 0;
  }
  return Math.round(((price - discountPrice) / price) * 100);
}

export function getProductDiscountPercent(
  product: Pick<Product, 'price' | 'discountPrice' | 'flashSale'>
): number {
  const effective = getEffectivePrice(product);
  return calculateDiscountPercent(product.price, effective < product.price ? effective : null);
}

export const MAX_PROFIT_MARGIN_PERCENT = 1000;

export function calculateSellingPriceFromCost(
  costPrice: number,
  profitMarginPercent: number
): number {
  if (
    !Number.isFinite(costPrice) ||
    costPrice <= 0 ||
    !Number.isFinite(profitMarginPercent) ||
    profitMarginPercent < 0
  ) {
    return 0;
  }
  return Math.round(costPrice * (1 + profitMarginPercent / 100));
}

export function calculateMarginPercentFromPrices(costPrice: number, sellingPrice: number): number {
  if (
    !Number.isFinite(costPrice) ||
    costPrice <= 0 ||
    !Number.isFinite(sellingPrice) ||
    sellingPrice <= 0
  ) {
    return 0;
  }
  return Math.round(((sellingPrice - costPrice) / costPrice) * 1000) / 10;
}

export function calculateDiscountPriceFromPercent(
  finalPrice: number,
  discountPercent: number
): number | null {
  if (
    !Number.isFinite(finalPrice) ||
    finalPrice <= 0 ||
    !Number.isFinite(discountPercent) ||
    discountPercent <= 0 ||
    discountPercent >= 100
  ) {
    return null;
  }
  const discounted = Math.round(finalPrice * (1 - discountPercent / 100));
  return discounted > 0 && discounted < finalPrice ? discounted : null;
}

export function resolveProductPricing(input: {
  pricingMode?: unknown;
  price?: unknown;
  costPrice?: unknown;
  profitMarginPercent?: unknown;
}):
  | {
      ok: true;
      price: number;
      costPrice: number | null;
      profitMarginPercent: number | null;
    }
  | { ok: false; error: string } {
  const mode = input.pricingMode === 'cost_plus' ? 'cost_plus' : 'direct';

  const parseOptionalNumber = (value: unknown): number | null | 'invalid' => {
    if (value === undefined || value === null || value === '') return null;
    const num = Number(value);
    return Number.isFinite(num) ? num : 'invalid';
  };

  if (mode === 'cost_plus') {
    const cost = parseOptionalNumber(input.costPrice);
    const margin = parseOptionalNumber(input.profitMarginPercent);
    if (cost === null || cost === 'invalid' || cost <= 0) {
      return { ok: false, error: 'قیمت خرید محصول باید عددی بزرگ‌تر از صفر باشد' };
    }
    if (
      margin === null ||
      margin === 'invalid' ||
      margin < 0 ||
      margin > MAX_PROFIT_MARGIN_PERCENT
    ) {
      return {
        ok: false,
        error: `درصد سود باید بین ۰ تا ${MAX_PROFIT_MARGIN_PERCENT} درصد باشد`,
      };
    }
    const roundedCost = Math.round(cost);
    const roundedMargin = Math.round(margin * 100) / 100;
    const computedPrice = calculateSellingPriceFromCost(roundedCost, roundedMargin);
    if (computedPrice <= 0) {
      return { ok: false, error: 'قیمت نهایی محاسبه‌شده باید بزرگ‌تر از صفر باشد' };
    }
    return {
      ok: true,
      price: computedPrice,
      costPrice: roundedCost,
      profitMarginPercent: roundedMargin,
    };
  }

  const directPrice = Number(input.price);
  if (!Number.isFinite(directPrice) || directPrice <= 0) {
    return { ok: false, error: 'قیمت محصول باید بزرگ‌تر از صفر باشد' };
  }
  const optionalCost = parseOptionalNumber(input.costPrice);
  const optionalMargin = parseOptionalNumber(input.profitMarginPercent);
  const cleanPrice = Math.round(directPrice);
  const cleanCost =
    optionalCost !== null && optionalCost !== 'invalid' && optionalCost > 0
      ? Math.round(optionalCost)
      : null;
  const cleanMargin =
    cleanCost !== null
      ? calculateMarginPercentFromPrices(cleanCost, cleanPrice)
      : optionalMargin !== null && optionalMargin !== 'invalid' && optionalMargin >= 0
        ? Math.round(optionalMargin * 100) / 100
        : null;

  return {
    ok: true,
    price: cleanPrice,
    costPrice: cleanCost,
    profitMarginPercent: cleanMargin,
  };
}

export function formatCountdownParts(
  endsAtIso: string,
  nowMs = Date.now()
): { expired: boolean; days: number; hours: number; minutes: number; seconds: number } {
  const endMs = new Date(endsAtIso).getTime();
  if (!Number.isFinite(endMs) || endMs <= nowMs) {
    return { expired: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const totalSec = Math.floor((endMs - nowMs) / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { expired: false, days, hours, minutes, seconds };
}

export function calculateAverageRating(ratings: number[]): { avg: number; count: number } {
  if (!ratings.length) return { avg: 0, count: 0 };
  const valid = ratings.filter((r) => Number.isFinite(r) && r >= 0 && r <= 5);
  if (!valid.length) return { avg: 0, count: 0 };
  const sum = valid.reduce((acc, r) => acc + r, 0);
  return {
    avg: Math.round((sum / valid.length) * 10) / 10,
    count: valid.length,
  };
}

export type StockState = 'in_stock' | 'low_stock' | 'out_of_stock';

export function getStockState(stock: number, lowStockThreshold = 5): StockState {
  if (stock <= 0) return 'out_of_stock';
  if (stock <= lowStockThreshold) return 'low_stock';
  return 'in_stock';
}

export function filterAndSortProducts(products: Product[], filters: ProductFilters): Product[] {
  const query = filters.search.trim().toLowerCase();
  const ramSet = new Set(filters.rams.map((r) => r.toLowerCase()));
  const storageSet = new Set(filters.storages.map((s) => s.toLowerCase()));
  const osSet = new Set(filters.oses.map((o) => o.toLowerCase()));

  const filtered = products.filter((p) => {
    if (!p.isActive) return false;

    if (filters.category !== 'all' && p.category !== filters.category) {
      return false;
    }

    if (filters.brands.length > 0 && !filters.brands.includes(p.brand)) {
      return false;
    }

    const effectivePrice = getEffectivePrice(p);
    if (filters.minPrice !== null && effectivePrice < filters.minPrice) {
      return false;
    }
    if (filters.maxPrice !== null && effectivePrice > filters.maxPrice) {
      return false;
    }

    if (filters.inStockOnly && p.stock <= 0) {
      return false;
    }

    if (filters.discountedOnly && getProductDiscountPercent(p) <= 0) {
      return false;
    }

    if (filters.minRating > 0 && p.ratingAvg < filters.minRating) {
      return false;
    }

    if (ramSet.size > 0 && !ramSet.has((p.specs.ram || '').toLowerCase())) {
      return false;
    }

    if (storageSet.size > 0 && !storageSet.has((p.specs.storage || '').toLowerCase())) {
      return false;
    }

    if (osSet.size > 0 && !osSet.has((p.specs.os || '').toLowerCase())) {
      return false;
    }

    if (query) {
      const specsText = Object.values(p.specs || {})
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      const haystack =
        `${p.title} ${p.subtitle} ${p.brand} ${p.sku} ${p.description} ${specsText}`.toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }

    return true;
  });

  const sorted = [...filtered];
  switch (filters.sort) {
    case 'price_asc':
      sorted.sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b));
      break;
    case 'price_desc':
      sorted.sort((a, b) => getEffectivePrice(b) - getEffectivePrice(a));
      break;
    case 'rating_desc':
      sorted.sort((a, b) => b.ratingAvg - a.ratingAvg || b.reviewCount - a.reviewCount);
      break;
    case 'newest':
      sorted.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      break;
    case 'featured':
    default:
      sorted.sort(
        (a, b) => Number(b.isFeatured) - Number(a.isFeatured) || b.ratingAvg - a.ratingAvg
      );
      break;
  }

  return sorted;
}

export function calculateShippingCost(
  subtotal: number,
  freeThreshold: number,
  shippingFee: number,
  city = '',
  deliveryMethod: DeliveryMethod = 'delivery'
): number {
  if (deliveryMethod === 'in_person') return 0;
  if (subtotal <= 0) return 0;
  if (subtotal >= freeThreshold) return 0;
  if (isHalfShippingCity(city)) {
    return Math.round(shippingFee * 0.5);
  }
  return shippingFee;
}

function normalizeSpecToken(raw: string | undefined): string {
  if (!raw) return '';
  const clean = raw
    .toUpperCase()
    .replace(/\s+SSD/g, '')
    .replace(/GB/g, 'G')
    .replace(/[^A-Z0-9]/g, '');
  return clean.slice(0, 6);
}

export function generateProductSku(input: {
  categoryPrefix: string;
  brandCode: string;
  ram?: string;
  storage?: string;
  modelHint?: string;
}): string {
  const catPart =
    (input.categoryPrefix || 'PRD')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4) || 'PRD';
  const brandPart =
    (input.brandCode || 'GEN')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4) || 'GEN';
  const ramPart = normalizeSpecToken(input.ram);
  const storagePart = normalizeSpecToken(input.storage);
  const hintPart = (input.modelHint || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);

  const parts = [catPart, brandPart];
  if (ramPart) parts.push(ramPart);
  if (storagePart) parts.push(storagePart);
  if (!ramPart && !storagePart && hintPart) parts.push(hintPart);

  return parts.join('-');
}

export function calculateCouponDiscount(
  subtotal: number,
  coupon: Coupon,
  nowMs = Date.now(),
  userUsedCount = 0
): { valid: boolean; discountAmount: number; error?: string } {
  if (!coupon.isActive) {
    return { valid: false, discountAmount: 0, error: 'این کد تخفیف غیرفعال است' };
  }
  if (coupon.expiresAt) {
    const expMs = new Date(coupon.expiresAt).getTime();
    if (Number.isFinite(expMs) && nowMs > expMs) {
      return {
        valid: false,
        discountAmount: 0,
        error: 'مهلت استفاده از این کد تخفیف به پایان رسیده است',
      };
    }
  }
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
    return {
      valid: false,
      discountAmount: 0,
      error: 'ظرفیت استفاده از این کد تخفیف تکمیل شده است',
    };
  }
  if (coupon.perUserLimit !== null && userUsedCount >= coupon.perUserLimit) {
    return {
      valid: false,
      discountAmount: 0,
      error: 'سقف مجاز استفاده از این کد تخفیف برای حساب کاربری شما تکمیل شده است',
    };
  }
  if (subtotal < coupon.minOrderAmount) {
    return {
      valid: false,
      discountAmount: 0,
      error: `حداقل مبلغ سبد خرید برای این کد ${new Intl.NumberFormat('fa-IR').format(coupon.minOrderAmount)} تومان است`,
    };
  }

  let discount =
    coupon.discountType === 'percent'
      ? Math.round((subtotal * Math.min(100, Math.max(0, coupon.discountValue))) / 100)
      : Math.round(Math.max(0, coupon.discountValue));

  if (coupon.maxDiscountAmount !== null && coupon.maxDiscountAmount > 0) {
    discount = Math.min(discount, coupon.maxDiscountAmount);
  }
  discount = Math.min(discount, subtotal);

  return { valid: true, discountAmount: discount };
}

export const STOREFRONT_PAGE_SIZE = 12;

export interface ClientPageResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
}

export function paginateItems<T>(
  items: T[],
  requestedPage = 1,
  pageSize = STOREFRONT_PAGE_SIZE
): ClientPageResult<T> {
  const safeSize = Math.max(1, Math.floor(pageSize) || STOREFRONT_PAGE_SIZE);
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / safeSize));
  const safePage = Math.min(totalPages, Math.max(1, Math.floor(requestedPage) || 1));
  const start = (safePage - 1) * safeSize;
  const sliced = items.slice(start, start + safeSize);

  return {
    items: sliced,
    page: safePage,
    pageSize: safeSize,
    total,
    totalPages,
    startIndex: total === 0 ? 0 : start + 1,
    endIndex: total === 0 ? 0 : start + sliced.length,
  };
}

export function buildPaginationPages(
  currentPage: number,
  totalPages: number
): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const left = Math.max(2, currentPage - 1);
  const right = Math.min(totalPages - 1, currentPage + 1);

  if (left > 2) pages.push('ellipsis');
  for (let p = left; p <= right; p += 1) {
    pages.push(p);
  }
  if (right < totalPages - 1) pages.push('ellipsis');
  pages.push(totalPages);

  return pages;
}
