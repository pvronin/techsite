export interface NormalizedOrderItem {
  productId: number;
  quantity: number;
}

/**
 * Validates cart rows and merges duplicate product IDs before inventory checks.
 * Invalid or oversized carts return null rather than reaching order persistence.
 */
export function normalizeOrderItems(items: unknown): NormalizedOrderItem[] | null {
  if (!Array.isArray(items) || items.length === 0 || items.length > 100) return null;

  const quantities = new Map<number, number>();
  for (const item of items) {
    if (!item || typeof item !== 'object') return null;
    const row = item as Record<string, unknown>;
    const productId = Number(row.productId);
    const quantity = Number(row.quantity);

    if (
      !Number.isSafeInteger(productId) ||
      productId <= 0 ||
      !Number.isSafeInteger(quantity) ||
      quantity <= 0
    ) {
      return null;
    }

    const combined = (quantities.get(productId) || 0) + quantity;
    if (!Number.isSafeInteger(combined)) return null;
    quantities.set(productId, combined);
  }

  return Array.from(quantities, ([productId, quantity]) => ({ productId, quantity }));
}
