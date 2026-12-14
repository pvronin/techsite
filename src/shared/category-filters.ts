import type { ProductFilters, StorefrontFacets } from './types';

export interface CategoryFilterCapabilities {
  showRam: boolean;
  showStorage: boolean;
  showOs: boolean;
  showSpecsSection: boolean;
}

export function getCategoryFilterCapabilities(
  category: string,
  facets?: Partial<StorefrontFacets> | null
): CategoryFilterCapabilities {
  const normalized = (category || 'all').trim().toLowerCase();
  const hasRam = (facets?.ramOptions?.length ?? 0) > 0;
  const hasStorage = (facets?.storageOptions?.length ?? 0) > 0;
  const hasOs = (facets?.osOptions?.length ?? 0) > 0;

  // Accessories (chargers, headphones, keyboards, hubs, external drives) do not use RAM or OS filters.
  const isAccessory = normalized === 'accessory';
  const showRam = !isAccessory && hasRam;
  const showOs = !isAccessory && hasOs;
  const showStorage = hasStorage;

  return {
    showRam,
    showStorage,
    showOs,
    showSpecsSection: showRam || showStorage || showOs,
  };
}

export function pruneFiltersForCategoryFacets(
  filters: ProductFilters,
  facets: StorefrontFacets
): ProductFilters {
  const caps = getCategoryFilterCapabilities(filters.category, facets);
  const brandSet = new Set(facets.brands);
  const ramSet = new Set(facets.ramOptions);
  const storageSet = new Set(facets.storageOptions);
  const osSet = new Set(facets.osOptions);

  return {
    ...filters,
    brands: facets.brands.length > 0 ? filters.brands.filter((b) => brandSet.has(b)) : [],
    rams: caps.showRam ? filters.rams.filter((r) => ramSet.has(r)) : [],
    storages: caps.showStorage ? filters.storages.filter((s) => storageSet.has(s)) : [],
    oses: caps.showOs ? filters.oses.filter((o) => osSet.has(o)) : [],
  };
}
