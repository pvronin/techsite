'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '../services/api';
import type { AppRoute } from '../shared/routing';
import type { ProductSuggestion } from '../shared/types';

const SUGGEST_CACHE_TTL_MS = 60_000;
const SUGGEST_CACHE_MAX_ENTRIES = 50;
const suggestCache = new Map<string, { ts: number; items: ProductSuggestion[] }>();

function cacheSuggestions(key: string, items: ProductSuggestion[]): void {
  suggestCache.delete(key);
  if (suggestCache.size >= SUGGEST_CACHE_MAX_ENTRIES) {
    const oldestKey = suggestCache.keys().next().value;
    if (oldestKey !== undefined) suggestCache.delete(oldestKey);
  }
  suggestCache.set(key, { ts: Date.now(), items });
}

export function useNavbarSearch(navigate: (route: AppRoute) => void) {
  const [searchTerm, setSearchTerm] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<ProductSuggestion[]>([]);
  const searchWrapperRef = useRef<HTMLDivElement | null>(null);
  const mobileSearchWrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const trimmed = searchTerm.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setSearchLoading(false);
      return;
    }

    const cacheKey = trimmed.toLowerCase();
    const cached = suggestCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < SUGGEST_CACHE_TTL_MS) {
      cacheSuggestions(cacheKey, cached.items);
      setSuggestions(cached.items);
      setSearchLoading(false);
      return;
    }
    if (cached) suggestCache.delete(cacheKey);

    const controller = new AbortController();
    setSearchLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.suggestProducts(trimmed, controller.signal, 7);
        if (controller.signal.aborted) return;
        const items = res.suggestions || [];
        cacheSuggestions(cacheKey, items);
        setSuggestions(items);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setSuggestions([]);
      } finally {
        if (!controller.signal.aborted) setSearchLoading(false);
      }
    }, 320);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchTerm]);

  useEffect(() => {
    const onDocPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      const inDesktop = searchWrapperRef.current?.contains(target);
      const inMobile = mobileSearchWrapperRef.current?.contains(target);
      if (!inDesktop && !inMobile) setSearchFocused(false);
    };
    document.addEventListener('mousedown', onDocPointerDown);
    return () => document.removeEventListener('mousedown', onDocPointerDown);
  }, []);

  const submitLiveSearch = (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    const query = searchTerm.trim();
    setSearchFocused(false);
    setMobileSearchOpen(false);
    navigate(query ? { view: 'store', query } : { view: 'store' });
  };

  return {
    searchTerm,
    setSearchTerm,
    searchFocused,
    setSearchFocused,
    mobileSearchOpen,
    setMobileSearchOpen,
    searchLoading,
    suggestions,
    setSuggestions,
    searchWrapperRef,
    mobileSearchWrapperRef,
    submitLiveSearch,
    showSuggestDropdown: searchFocused && searchTerm.trim().length > 0,
  };
}
