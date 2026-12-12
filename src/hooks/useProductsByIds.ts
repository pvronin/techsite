'use client';

import { useEffect, useState } from 'react';
import { api } from '../services/api';
import type { Product } from '../shared/types';

/**
 * Fetches only the requested active products instead of relying on the
 * first page kept in the global store context.
 */
export function useProductsByIds(ids: readonly number[]): Product[] {
  const idKey = Array.from(
    new Set(ids.filter((id) => Number.isSafeInteger(id) && id > 0))
  )
    .slice(0, 800)
    .join(',');

  const [products, setProducts] = useState<Product[]>([]);

  useEffect(() => {
    let active = true;
    if (!idKey) {
      setProducts([]);
      return () => {
        active = false;
      };
    }

    const requestedIds = idKey.split(',').map(Number);
    api
      .getProductsByIds(requestedIds)
      .then((result) => {
        if (active) setProducts(result.products);
      })
      .catch(() => {
        if (active) setProducts([]);
      });

    return () => {
      active = false;
    };
  }, [idKey]);

  return products;
}
