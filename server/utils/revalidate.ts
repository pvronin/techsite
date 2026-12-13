import { revalidatePath, revalidateTag } from 'next/cache';

export function revalidateStorefrontCache(options?: {
  productSlug?: string;
  categorySlug?: string;
}): void {
  try {
    revalidateTag('storefront', { expire: 0 });
    revalidatePath('/');
    revalidatePath('/deals');
    revalidatePath('/compare');
    revalidatePath('/shop');
    revalidatePath('/category/[slug]', 'page');
    revalidatePath('/product/[slug]', 'page');
    if (options?.productSlug) {
      revalidatePath(`/product/${encodeURIComponent(options.productSlug)}`);
    }
    if (options?.categorySlug) {
      revalidatePath(`/category/${encodeURIComponent(options.categorySlug)}`);
    }
  } catch {
    // Safe no-op when executed outside Next.js server/request context (e.g. node:test)
  }
}
