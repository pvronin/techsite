import React from 'react';
import Link from 'next/link';
import { routeToPath } from '../../shared/routing';

export function ProductBreadcrumbServer({
  productTitle,
  productSku,
  categorySlug,
  categoryName,
  homeLabel,
  shopLabel,
}: {
  productTitle: string;
  productSku: string;
  categorySlug: string;
  categoryName: string;
  homeLabel: string;
  shopLabel: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 flex-wrap">
        <Link href="/" className="hover:text-slate-900">
          {homeLabel}
        </Link>
        <span aria-hidden>/</span>
        <Link href="/shop" className="hover:text-slate-900">
          {shopLabel}
        </Link>
        <span aria-hidden>/</span>
        <Link
          href={routeToPath({ view: 'category', categorySlug })}
          className="hover:text-slate-900"
        >
          {categoryName}
        </Link>
        <span aria-hidden>/</span>
        <span className="text-slate-900 font-semibold line-clamp-1">{productTitle}</span>
      </nav>
      <span className="font-mono text-slate-500">SKU: {productSku}</span>
    </div>
  );
}
