import type { DatabaseSync } from 'node:sqlite';
import type {
  Product,
  ProductCategory,
  ProductFlashSaleInfo,
  ProductSpecs,
} from '../../src/shared/types';

interface RawProductRow {
  id: number;
  sku: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  category: ProductCategory;
  brand: string;
  price: number;
  discount_price: number | null;
  stock: number;
  low_stock_threshold: number;
  warehouse_location: string;
  image_url: string;
  images_json: string;
  specs_json: string;
  rating_avg: number;
  review_count: number;
  is_featured: number;
  is_active: number;
  created_at: string;
  updated_at: string;
}

function mapProduct(row: RawProductRow, flashSale: ProductFlashSaleInfo | null = null): Product {
  let specs: ProductSpecs = {};
  try {
    specs = JSON.parse(row.specs_json || '{}');
  } catch {
    specs = {};
  }

  let images: string[] = [];
  try {
    const parsed = JSON.parse(row.images_json || '[]');
    if (Array.isArray(parsed)) {
      images = parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
    }
  } catch {
    images = [];
  }
  if (images.length === 0 && row.image_url) {
    images = [row.image_url];
  }

  return {
    id: row.id,
    sku: row.sku,
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle,
    description: row.description,
    category: row.category,
    brand: row.brand,
    price: row.price,
    discountPrice: row.discount_price,
    flashSale,
    stock: row.stock,
    lowStockThreshold: row.low_stock_threshold,
    warehouseLocation: row.warehouse_location,
    imageUrl: images[0] || row.image_url,
    images,
    specs,
    ratingAvg: Number(row.rating_avg || 0),
    reviewCount: Number(row.review_count || 0),
    isFeatured: row.is_featured === 1,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class SqliteProductRepository {
  constructor(private readonly db: DatabaseSync) {}

  private getActiveFlashMap(): Map<number, ProductFlashSaleInfo> {
    const map = new Map<number, ProductFlashSaleInfo>();
    const now = new Date().toISOString();
    const rows = this.db
      .prepare(
        `SELECT fc.id AS campaign_id, fc.title AS campaign_title, fc.ends_at,
                fci.product_id, fci.flash_price
         FROM flash_campaigns fc
         JOIN flash_campaign_items fci ON fci.campaign_id = fc.id
         WHERE fc.is_active = 1 AND fc.starts_at <= ? AND fc.ends_at > ?
         ORDER BY fci.flash_price ASC`
      )
      .all(now, now) as unknown as Array<{
      campaign_id: number;
      campaign_title: string;
      ends_at: string;
      product_id: number;
      flash_price: number;
    }>;

    for (const r of rows) {
      if (!map.has(r.product_id)) {
        map.set(r.product_id, {
          campaignId: r.campaign_id,
          campaignTitle: r.campaign_title,
          endsAt: r.ends_at,
          flashPrice: r.flash_price,
        });
      }
    }
    return map;
  }

  listAll(includeInactive = false): Product[] {
    const query = includeInactive
      ? 'SELECT * FROM products ORDER BY is_featured DESC, created_at DESC'
      : 'SELECT * FROM products WHERE is_active = 1 ORDER BY is_featured DESC, created_at DESC';
    const rows = this.db.prepare(query).all() as unknown as RawProductRow[];
    const flashMap = this.getActiveFlashMap();
    return rows.map((row) => mapProduct(row, flashMap.get(row.id) || null));
  }

  findById(id: number): Product | null {
    const row = this.db.prepare('SELECT * FROM products WHERE id = ? LIMIT 1').get(id) as
      | RawProductRow
      | undefined;
    if (!row) return null;
    const flashMap = this.getActiveFlashMap();
    return mapProduct(row, flashMap.get(row.id) || null);
  }

  findBySlugOrId(slugOrId: string): Product | null {
    const clean = slugOrId.trim();
    if (/^\d+$/.test(clean)) {
      return this.findById(Number(clean));
    }
    const row = this.db.prepare('SELECT * FROM products WHERE slug = ? LIMIT 1').get(clean) as
      | RawProductRow
      | undefined;
    if (!row) return null;
    const flashMap = this.getActiveFlashMap();
    return mapProduct(row, flashMap.get(row.id) || null);
  }

  findBySku(sku: string): Product | null {
    const row = this.db.prepare('SELECT * FROM products WHERE sku = ? LIMIT 1').get(sku.trim()) as
      | RawProductRow
      | undefined;
    return row ? mapProduct(row) : null;
  }

  create(input: {
    sku: string;
    slug: string;
    title: string;
    subtitle: string;
    description: string;
    category: ProductCategory;
    brand: string;
    price: number;
    discountPrice: number | null;
    stock: number;
    lowStockThreshold: number;
    warehouseLocation: string;
    images: string[];
    specs: ProductSpecs;
    isFeatured: boolean;
    isActive: boolean;
  }): Product {
    const now = new Date().toISOString();
    const cleanImages = input.images.map((u) => u.trim()).filter(Boolean);
    const primaryImage = cleanImages[0] || '';

    const res = this.db
      .prepare(
        `INSERT INTO products (
          sku, slug, title, subtitle, description, category, brand,
          price, discount_price, stock, low_stock_threshold, warehouse_location,
          image_url, images_json, specs_json, rating_avg, review_count, is_featured, is_active,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?)`
      )
      .run(
        input.sku.trim(),
        input.slug.trim(),
        input.title.trim(),
        input.subtitle.trim(),
        input.description.trim(),
        input.category,
        input.brand.trim(),
        Math.round(input.price),
        input.discountPrice !== null ? Math.round(input.discountPrice) : null,
        Math.max(0, Math.round(input.stock)),
        Math.max(1, Math.round(input.lowStockThreshold)),
        input.warehouseLocation.trim() || 'A-01',
        primaryImage,
        JSON.stringify(cleanImages),
        JSON.stringify(input.specs || {}),
        input.isFeatured ? 1 : 0,
        input.isActive ? 1 : 0,
        now,
        now
      );

    const created = this.findById(Number(res.lastInsertRowid));
    if (!created) throw new Error('Failed to load created product');
    return created;
  }

  update(
    id: number,
    updates: Partial<{
      sku: string;
      slug: string;
      title: string;
      subtitle: string;
      description: string;
      category: ProductCategory;
      brand: string;
      price: number;
      discountPrice: number | null;
      stock: number;
      lowStockThreshold: number;
      warehouseLocation: string;
      images: string[];
      specs: ProductSpecs;
      isFeatured: boolean;
      isActive: boolean;
    }>
  ): Product | null {
    const existing = this.findById(id);
    if (!existing) return null;
    const now = new Date().toISOString();

    const nextImages =
      updates.images !== undefined
        ? updates.images.map((u) => u.trim()).filter(Boolean)
        : existing.images;
    const nextPrimaryImage = nextImages[0] || existing.imageUrl;

    this.db
      .prepare(
        `UPDATE products SET
          sku = ?, slug = ?, title = ?, subtitle = ?, description = ?,
          category = ?, brand = ?, price = ?, discount_price = ?,
          stock = ?, low_stock_threshold = ?, warehouse_location = ?,
          image_url = ?, images_json = ?, specs_json = ?, is_featured = ?, is_active = ?, updated_at = ?
        WHERE id = ?`
      )
      .run(
        updates.sku !== undefined ? updates.sku.trim() : existing.sku,
        updates.slug !== undefined ? updates.slug.trim() : existing.slug,
        updates.title !== undefined ? updates.title.trim() : existing.title,
        updates.subtitle !== undefined ? updates.subtitle.trim() : existing.subtitle,
        updates.description !== undefined ? updates.description.trim() : existing.description,
        updates.category ?? existing.category,
        updates.brand !== undefined ? updates.brand.trim() : existing.brand,
        updates.price !== undefined ? Math.round(updates.price) : existing.price,
        updates.discountPrice !== undefined
          ? updates.discountPrice !== null
            ? Math.round(updates.discountPrice)
            : null
          : existing.discountPrice,
        updates.stock !== undefined ? Math.max(0, Math.round(updates.stock)) : existing.stock,
        updates.lowStockThreshold !== undefined
          ? Math.max(1, Math.round(updates.lowStockThreshold))
          : existing.lowStockThreshold,
        updates.warehouseLocation !== undefined
          ? updates.warehouseLocation.trim()
          : existing.warehouseLocation,
        nextPrimaryImage,
        JSON.stringify(nextImages),
        JSON.stringify(updates.specs ?? existing.specs),
        updates.isFeatured !== undefined ? (updates.isFeatured ? 1 : 0) : existing.isFeatured ? 1 : 0,
        updates.isActive !== undefined ? (updates.isActive ? 1 : 0) : existing.isActive ? 1 : 0,
        now,
        id
      );

    return this.findById(id);
  }

  updateInventoryFields(
    id: number,
    stock: number,
    lowStockThreshold?: number,
    warehouseLocation?: string
  ): Product | null {
    const existing = this.findById(id);
    if (!existing) return null;
    const now = new Date().toISOString();

    this.db
      .prepare(
        `UPDATE products
         SET stock = ?, low_stock_threshold = ?, warehouse_location = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        Math.max(0, Math.round(stock)),
        lowStockThreshold !== undefined ? Math.max(1, Math.round(lowStockThreshold)) : existing.lowStockThreshold,
        warehouseLocation !== undefined ? warehouseLocation.trim() : existing.warehouseLocation,
        now,
        id
      );

    return this.findById(id);
  }

  delete(id: number): boolean {
    const res = this.db.prepare('DELETE FROM products WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  recalculateRating(productId: number): void {
    const stats = this.db
      .prepare(
        `SELECT COUNT(*) as cnt, COALESCE(AVG(rating), 0) as avg_rating
         FROM reviews
         WHERE product_id = ? AND is_approved = 1`
      )
      .get(productId) as { cnt: number; avg_rating: number };

    const rounded = stats.cnt > 0 ? Math.round(stats.avg_rating * 10) / 10 : 0;
    this.db
      .prepare('UPDATE products SET rating_avg = ?, review_count = ? WHERE id = ?')
      .run(rounded, stats.cnt, productId);
  }
}
