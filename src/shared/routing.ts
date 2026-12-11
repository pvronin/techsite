export type AppRoute =
  | { view: 'home' }
  | { view: 'store'; query?: string }
  | { view: 'deals' }
  | { view: 'category'; categorySlug: string }
  | { view: 'product'; slugOrId: string }
  | { view: 'compare' }
  | { view: 'about' }
  | { view: 'contact' }
  | { view: 'profile' }
  | { view: 'bookmarks' }
  | { view: 'orders' }
  | { view: 'warehouse' }
  | { view: 'admin' }
  | { view: 'not_found'; path: string };

export function parseUrlToRoute(urlOrPathname: string): AppRoute {
  const qIdx = urlOrPathname.indexOf('?');
  const rawPath = qIdx >= 0 ? urlOrPathname.slice(0, qIdx) : urlOrPathname;
  const rawSearch = qIdx >= 0 ? urlOrPathname.slice(qIdx) : '';
  const clean = rawPath.replace(/\/+$/, '') || '/';

  if (clean === '/') return { view: 'home' };
  if (clean === '/shop') {
    const query = rawSearch ? new URLSearchParams(rawSearch).get('q')?.trim() : undefined;
    return query ? { view: 'store', query } : { view: 'store' };
  }
  if (clean === '/deals') return { view: 'deals' };
  if (clean === '/compare') return { view: 'compare' };
  if (clean === '/about') return { view: 'about' };
  if (clean === '/contact') return { view: 'contact' };
  if (clean === '/profile') return { view: 'profile' };
  if (clean === '/bookmarks') return { view: 'bookmarks' };
  if (clean === '/orders') return { view: 'orders' };
  if (clean === '/warehouse') return { view: 'warehouse' };
  if (clean === '/admin') return { view: 'admin' };

  if (clean.startsWith('/category/')) {
    const slug = decodeURIComponent(clean.slice('/category/'.length)).trim();
    if (slug && !slug.includes('/')) return { view: 'category', categorySlug: slug };
  }

  if (clean.startsWith('/product/')) {
    const slugOrId = decodeURIComponent(clean.slice('/product/'.length)).trim();
    if (slugOrId && !slugOrId.includes('/')) return { view: 'product', slugOrId };
  }

  return { view: 'not_found', path: clean };
}

export function routeToPath(route: AppRoute): string {
  switch (route.view) {
    case 'home':
      return '/';
    case 'store':
      return route.query?.trim() ? `/shop?q=${encodeURIComponent(route.query.trim())}` : '/shop';
    case 'deals':
      return '/deals';
    case 'compare':
      return '/compare';
    case 'category':
      return `/category/${encodeURIComponent(route.categorySlug)}`;
    case 'product':
      return `/product/${encodeURIComponent(route.slugOrId)}`;
    case 'about':
      return '/about';
    case 'contact':
      return '/contact';
    case 'profile':
      return '/profile';
    case 'bookmarks':
      return '/bookmarks';
    case 'orders':
      return '/orders';
    case 'warehouse':
      return '/warehouse';
    case 'admin':
      return '/admin';
    case 'not_found':
      return route.path || '/404';
  }
}
