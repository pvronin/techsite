'use client';

import { useEffect, useMemo, useState } from 'react';
import { api } from '../services/api';
import type { Product } from '../shared/types';

/**
 * Fetches only the requested active products instead of relying on the
 * first page kept in the global store context. Can skip initial mount fetch
 * when SSR already provided the requested records.
 */
export function useProductsByIds(
  ids: readonly number[],
  initialProducts?: Product[]
): Product[] {
  const idList = useMemo(
    () =>
      Array.from(new Set(ids.filter((id) => Number.isSafeInteger(id) && id > 0))).slice(0, 800),
    [ids]
  );
  const idKey = idList.join(',');

  const initialMap = useMemo(() => {
    const map = new Map<number, Product>();
    if (initialProducts) {
      for (const product of initialProducts) {
        map.set(product.id, product);
      }
    }
    return map;
  }, [initialProducts]);

  const coveredInitial = useMemo(() => {
    if (idList.length === 0 || initialMap.size === 0) return null;
    if (!idList.every((id) => initialMap.has(id))) return null;
    return idList.map((id) => initialMap.get(id)!);
  }, [idList, initialMap]);

  const [fetchedState, setFetchedState] = useState<{ key: string; products: Product[] }>({
    key: '',
    products: [],
  });

  useEffect(() => {
    let active = true;
    if (!idKey || coveredInitial !== null) {
      return () => {
        active = false;
      };
    }

    const requestedIds = idKey.split(',').map(Number);
    api
      .getProductsByIds(requestedIds)
      .then((result) => {
        if (active) {
          setFetchedState({ key: idKey, products: result.products });
        }
      })
      .catch(() => {
        if (active) {
          setFetchedState({ key: idKey, products: [] });
        }
      });

    return () => {
      active = false;
    };
  }, [idKey, coveredInitial]);

  if (!idKey) return [];
  if (coveredInitial !== null) return coveredInitial;
  return fetchedState.key === idKey ? fetchedState.products : [];
}
