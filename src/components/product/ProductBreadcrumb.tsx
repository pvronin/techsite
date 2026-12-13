'use client';

import React from 'react';
import Link from 'next/link';
import type { TranslationDict } from '../../shared/i18n';
import { type AppRoute, routeToPath } from '../../shared/routing';

interface ProductBreadcrumbProps {
  productTitle: string;
  productSku: string;
  categorySlug: string;
  categoryName: string;
  t: TranslationDict;
  onNavigate: (next: AppRoute) => void;
}

export const ProductBreadcrumb: React.FC<ProductBreadcrumbProps> = ({
  productTitle,
  productSku,
  categorySlug,
  categoryName,
  t,
  onNavigate,
}) => (
  <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
    <nav
      aria-label="Breadcrumb"
      className="flex flex-wrap items-center gap-x-1.5 gap-y-1 min-w-0 max-w-full text-[11px] sm:text-xs text-slate-500"
    >
      <Link
        href="/"
        onClick={(e) => {
          e.preventDefault();
          onNavigate({ view: 'home' });
        }}
        className="hover:text-slate-900 whitespace-nowrap"
      >
        {t.navHome}
      </Link>
      <span aria-hidden="true">/</span>
      <a
        href="/shop"
        onClick={(e) => {
          e.preventDefault();
          onNavigate({ view: 'store' });
        }}
        className="hover:text-slate-900 whitespace-nowrap"
      >
        {t.navStore}
      </a>
      <span aria-hidden="true">/</span>
      <a
        href={routeToPath({ view: 'category', categorySlug })}
        onClick={(e) => {
          e.preventDefault();
          onNavigate({ view: 'category', categorySlug });
        }}
        className="hover:text-slate-900 whitespace-nowrap"
      >
        {categoryName}
      </a>
      <span aria-hidden="true">/</span>
      <span className="text-slate-900 font-semibold truncate min-w-0 max-w-[165px] sm:max-w-[300px]">
        {productTitle}
      </span>
    </nav>

    <div className="text-[11px] sm:text-xs text-slate-500 font-mono tabular-nums shrink-0">
      SKU: {productSku}
    </div>
  </div>
);
