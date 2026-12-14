import test from 'node:test';
import assert from 'node:assert/strict';
import { getCategoryFilterCapabilities, pruneFiltersForCategoryFacets } from './category-filters';
import { DEFAULT_STOREFRONT_FILTERS } from './storefront-query';
import type { StorefrontFacets } from './types';

test('getCategoryFilterCapabilities enables RAM/Storage/OS for mobile & laptop and suppresses RAM/OS for accessories', () => {
  const mobileCaps = getCategoryFilterCapabilities('mobile', {
    ramOptions: ['8GB', '12GB'],
    storageOptions: ['256GB', '512GB'],
    osOptions: ['Android 15', 'iOS 18', 'iPadOS 18'],
  });
  assert.deepEqual(mobileCaps, {
    showRam: true,
    showStorage: true,
    showOs: true,
    showSpecsSection: true,
  });

  const accessoryWithDriveCaps = getCategoryFilterCapabilities('accessory', {
    ramOptions: ['16GB'], // even if polluted, accessory policy hides RAM & OS
    storageOptions: ['2TB SSD'],
    osOptions: ['Windows 11 Pro'],
  });
  assert.deepEqual(accessoryWithDriveCaps, {
    showRam: false,
    showStorage: true,
    showOs: false,
    showSpecsSection: true,
  });

  const accessoryEmptyCaps = getCategoryFilterCapabilities('accessory', {
    ramOptions: [],
    storageOptions: [],
    osOptions: [],
  });
  assert.deepEqual(accessoryEmptyCaps, {
    showRam: false,
    showStorage: false,
    showOs: false,
    showSpecsSection: false,
  });
});

test('pruneFiltersForCategoryFacets removes incompatible selections when switching categories', () => {
  const mobileFacets: StorefrontFacets = {
    brands: ['Apple', 'Samsung'],
    ramOptions: ['8GB', '12GB'],
    storageOptions: ['256GB', '512GB'],
    osOptions: ['iOS 18', 'Android 15'],
  };

  const dirtyFilters = {
    ...DEFAULT_STOREFRONT_FILTERS,
    category: 'mobile',
    brands: ['Apple', 'Lenovo'],
    rams: ['8GB', '32GB'],
    storages: ['256GB', '2TB SSD'],
    oses: ['iOS 18', 'Windows 11 Pro'],
  };

  const pruned = pruneFiltersForCategoryFacets(dirtyFilters, mobileFacets);
  assert.deepEqual(pruned.brands, ['Apple']);
  assert.deepEqual(pruned.rams, ['8GB']);
  assert.deepEqual(pruned.storages, ['256GB']);
  assert.deepEqual(pruned.oses, ['iOS 18']);

  const accFacets: StorefrontFacets = {
    brands: ['Anker', 'Sony'],
    ramOptions: [],
    storageOptions: [],
    osOptions: [],
  };
  const accPruned = pruneFiltersForCategoryFacets(
    { ...dirtyFilters, category: 'accessory' },
    accFacets
  );
  assert.deepEqual(accPruned.brands, []);
  assert.deepEqual(accPruned.rams, []);
  assert.deepEqual(accPruned.storages, []);
  assert.deepEqual(accPruned.oses, []);
});
