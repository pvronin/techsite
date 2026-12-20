import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type {
  AdminProductSortField,
  AdminProductsQuery,
  PaginatedResult,
  Product,
  ProductCategory,
  ProductFlashSaleInfo,
  ProductSpecs,
  ProductSuggestion,
  StorefrontFacets,
  StorefrontProductsQuery,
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
  cost_price: number | null;
  profit_margin_percent: number | null;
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

function mapProduct(
  row: RawProductRow,
  flashSale: ProductFlashSaleInfo | null = null,
  includeCostPricing = false
): Product {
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

  const product: Product = {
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

  if (includeCostPricing) {
    product.costPrice = row.cost_price ?? null;
    product.profitMarginPercent = row.profit_margin_percent ?? null;
  }

  return product;
}

const PRODUCT_SORT_COLUMNS: Record<AdminProductSortField, string> = {
  title: 'title',
  sku: 'sku',
  category: 'category',
  price: 'COALESCE(discount_price, price)',
  stock: 'stock',
  rating: 'rating_avg',
  createdAt: 'created_at',
};

function appendProductSearchClauses(options: {
  search: string;
  tableAlias: string;
  ftsColumns: string[];
  likeColumns: string[];
  where: string[];
  params: SQLInputValue[];
}): void {
  const clean = options.search.trim();
  if (!clean) return;

  const rawTokens = clean
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 6);

  const ftsTokens = rawTokens.filter((t) => t.length >= 3);
  const shortTokens = rawTokens.filter((t) => t.length < 3);

  const aliasPrefix = options.tableAlias ? `${options.tableAlias}.` : '';

  if (ftsTokens.length > 0) {
    const colScope = `{${options.ftsColumns.join(' ')}}`;
    const matchExpr = ftsTokens
      .map((token) => `${colScope} : "${token.replace(/"/g, '""')}"`)
      .join(' AND ');
    options.where.push(
      `${aliasPrefix}id IN (SELECT rowid FROM products_fts WHERE products_fts MATCH ?)`
    );
    options.params.push(matchExpr);
  }

  for (const token of shortTokens) {
    const pattern = `%${token}%`;
    const ors = options.likeColumns.map((col) => `${aliasPrefix}${col} LIKE ?`).join(' OR ');
    options.where.push(`(${ors})`);
    for (let i = 0; i < options.likeColumns.length; i += 1) {
      options.params.push(pattern);
    }
  }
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

  listPaginatedForStorefront(query: StorefrontProductsQuery = {}): PaginatedResult<Product> {
    const pageSize = Math.min(48, Math.max(1, Math.round(Number(query.pageSize) || 12)));
    const now = new Date().toISOString();
    const where: string[] = ['p.is_active = 1'];
    const params: SQLInputValue[] = [];
    const regularPrice = `CASE WHEN p.discount_price IS NOT NULL AND p.discount_price > 0 AND p.discount_price < p.price THEN p.discount_price ELSE p.price END`;
    const flashPrice = `COALESCE((
      SELECT MIN(fci.flash_price)
      FROM flash_campaign_items fci
      JOIN flash_campaigns fc ON fc.id = fci.campaign_id
      WHERE fci.product_id = p.id
        AND fc.is_active = 1
        AND fc.starts_at <= ?
        AND fc.ends_at > ?
    ), p.price)`;
    const effectivePrice = `MIN(${regularPrice}, ${flashPrice})`;

    const search = typeof query.search === 'string' ? query.search.trim().slice(0, 100) : '';
    if (search) {
      appendProductSearchClauses({
        search,
        tableAlias: 'p',
        ftsColumns: ['title', 'subtitle', 'brand', 'sku', 'category', 'description', 'specs_json'],
        likeColumns: ['title', 'subtitle', 'brand', 'sku', 'category', 'description', 'specs_json'],
        where,
        params,
      });
    }

    const category = typeof query.category === 'string' ? query.category.trim() : '';
    if (category && category !== 'all') {
      where.push('p.category = ?');
      params.push(category);
    }

    const addInFilter = (column: string, values: string[] | undefined) => {
      const clean = Array.isArray(values)
        ? values
            .filter(
              (value): value is string => typeof value === 'string' && value.trim().length > 0
            )
            .slice(0, 20)
        : [];
      if (clean.length) {
        where.push(`${column} IN (${clean.map(() => '?').join(', ')})`);
        params.push(...clean);
      }
    };
    addInFilter('p.brand', query.brands);
    addInFilter(`json_extract(p.specs_json, '$.ram')`, query.rams);
    addInFilter(`json_extract(p.specs_json, '$.storage')`, query.storages);
    addInFilter(`json_extract(p.specs_json, '$.os')`, query.oses);

    if (
      query.minPrice !== null &&
      query.minPrice !== undefined &&
      Number.isFinite(query.minPrice)
    ) {
      where.push(`${effectivePrice} >= ?`);
      params.push(now, now, Math.max(0, query.minPrice));
    }
    if (
      query.maxPrice !== null &&
      query.maxPrice !== undefined &&
      Number.isFinite(query.maxPrice)
    ) {
      where.push(`${effectivePrice} <= ?`);
      params.push(now, now, Math.max(0, query.maxPrice));
    }
    if (query.inStockOnly) where.push('p.stock > 0');
    if (query.featuredOnly) where.push('p.is_featured = 1');
    if (query.discountedOnly) {
      where.push(`${effectivePrice} < p.price`);
      params.push(now, now);
    }
    if (Number.isFinite(query.minRating) && Number(query.minRating) > 0) {
      where.push('p.rating_avg >= ?');
      params.push(Math.min(5, Math.max(0, Number(query.minRating))));
    }

    const whereSql = `WHERE ${where.join(' AND ')}`;
    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM products p ${whereSql}`)
      .get(...params) as { cnt: number };
    const total = countRow.cnt;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(totalPages, Math.max(1, Math.round(Number(query.page) || 1)));
    const offset = (page - 1) * pageSize;

    const sort = query.sort || 'featured';
    const orderBy =
      sort === 'price_asc'
        ? `${effectivePrice} ASC, p.id DESC`
        : sort === 'price_desc'
          ? `${effectivePrice} DESC, p.id DESC`
          : sort === 'rating_desc'
            ? 'p.rating_avg DESC, p.review_count DESC, p.id DESC'
            : sort === 'newest'
              ? 'p.created_at DESC, p.id DESC'
              : 'p.is_featured DESC, p.rating_avg DESC, p.created_at DESC, p.id DESC';
    const sortParams: SQLInputValue[] =
      sort === 'price_asc' || sort === 'price_desc' ? [now, now] : [];

    const rows = this.db
      .prepare(`SELECT p.* FROM products p ${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
      .all(...params, ...sortParams, pageSize, offset) as unknown as RawProductRow[];
    const flashMap = this.getActiveFlashMap();

    return {
      items: rows.map((row) => mapProduct(row, flashMap.get(row.id) || null)),
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  getHomepageSnapshot(
    categoryLimit = 12,
    showcaseLimit = 8
  ): {
    featuredOrDiscounted: Product[];
    laptopProducts: Product[];
    mobileProducts: Product[];
    accessoryProducts: Product[];
    categoryTotals: Record<string, number>;
  } {
    const now = new Date().toISOString();
    const regularPrice = `CASE WHEN p.discount_price IS NOT NULL AND p.discount_price > 0 AND p.discount_price < p.price THEN p.discount_price ELSE p.price END`;
    const flashPrice = `COALESCE((
      SELECT MIN(fci.flash_price)
      FROM flash_campaign_items fci
      JOIN flash_campaigns fc ON fc.id = fci.campaign_id
      WHERE fci.product_id = p.id
        AND fc.is_active = 1
        AND fc.starts_at <= ?
        AND fc.ends_at > ?
    ), p.price)`;
    const effectivePrice = `MIN(${regularPrice}, ${flashPrice})`;

    const flashMap = this.getActiveFlashMap();

    const countRows = this.db
      .prepare(
        'SELECT category, COUNT(*) AS cnt FROM products WHERE is_active = 1 GROUP BY category'
      )
      .all() as Array<{ category: string; cnt: number }>;
    const categoryTotals: Record<string, number> = {
      laptop: 0,
      mobile: 0,
      accessory: 0,
    };
    for (const row of countRows) {
      categoryTotals[row.category] = Number(row.cnt || 0);
    }

    const safeShowcaseLimit = Math.min(24, Math.max(1, Math.round(showcaseLimit)));
    const showcaseRows = this.db
      .prepare(
        `SELECT p.*,
                CASE WHEN ${effectivePrice} < p.price THEN 1 ELSE 0 END AS is_discounted
         FROM products p
         WHERE p.is_active = 1
         ORDER BY is_discounted DESC, p.is_featured DESC, p.rating_avg DESC, p.created_at DESC, p.id DESC
         LIMIT ?`
      )
      .all(now, now, safeShowcaseLimit) as unknown as RawProductRow[];

    const safeCatLimit = Math.min(24, Math.max(1, Math.round(categoryLimit)));
    const categoryRows = this.db
      .prepare(
        `SELECT *
         FROM (
           SELECT p.*,
                  ROW_NUMBER() OVER (
                    PARTITION BY p.category
                    ORDER BY p.is_featured DESC, p.rating_avg DESC, p.created_at DESC, p.id DESC
                  ) AS rn
           FROM products p
           WHERE p.is_active = 1
             AND p.category IN ('laptop', 'mobile', 'accessory')
         ) ranked
         WHERE rn <= ?
         ORDER BY category ASC, rn ASC`
      )
      .all(safeCatLimit) as unknown as RawProductRow[];

    const laptopProducts: Product[] = [];
    const mobileProducts: Product[] = [];
    const accessoryProducts: Product[] = [];
    for (const row of categoryRows) {
      const mapped = mapProduct(row, flashMap.get(row.id) || null);
      if (row.category === 'laptop') laptopProducts.push(mapped);
      else if (row.category === 'mobile') mobileProducts.push(mapped);
      else if (row.category === 'accessory') accessoryProducts.push(mapped);
    }

    return {
      featuredOrDiscounted: showcaseRows.map((row) =>
        mapProduct(row, flashMap.get(row.id) || null)
      ),
      laptopProducts,
      mobileProducts,
      accessoryProducts,
      categoryTotals,
    };
  }

  getStorefrontFacets(category?: string): StorefrontFacets {
    const cleanCategory = typeof category === 'string' ? category.trim() : '';
    const hasCategory = cleanCategory !== '' && cleanCategory !== 'all';
    const catSql = hasCategory ? ' AND category = ?' : '';
    const catParams: SQLInputValue[] = hasCategory ? [cleanCategory] : [];

    const sortCapacity = (values: string[]) =>
      values.sort((a, b) => {
        const toGb = (s: string): number => {
          const match = /(\d+(?:\.\d+)?)\s*(TB|GB)/i.exec(s);
          if (!match) return Number.MAX_SAFE_INTEGER;
          const num = Number(match[1]);
          return match[2].toUpperCase() === 'TB' ? num * 1024 : num;
        };
        const diff = toGb(a) - toGb(b);
        return diff !== 0 ? diff : a.localeCompare(b, 'en', { numeric: true });
      });

    const brands = this.db
      .prepare(
        `SELECT DISTINCT brand AS value FROM products WHERE is_active = 1${catSql} ORDER BY brand COLLATE NOCASE`
      )
      .all(...catParams) as unknown as Array<{ value: string }>;
    const rams = this.db
      .prepare(
        `SELECT DISTINCT json_extract(specs_json, '$.ram') AS value
       FROM products WHERE is_active = 1${catSql}
         AND json_extract(specs_json, '$.ram') IS NOT NULL
         AND TRIM(json_extract(specs_json, '$.ram')) != ''`
      )
      .all(...catParams) as unknown as Array<{ value: string }>;
    const storages = this.db
      .prepare(
        `SELECT DISTINCT json_extract(specs_json, '$.storage') AS value
       FROM products WHERE is_active = 1${catSql}
         AND json_extract(specs_json, '$.storage') IS NOT NULL
         AND TRIM(json_extract(specs_json, '$.storage')) != ''`
      )
      .all(...catParams) as unknown as Array<{ value: string }>;
    const oses = this.db
      .prepare(
        `SELECT DISTINCT json_extract(specs_json, '$.os') AS value
       FROM products WHERE is_active = 1${catSql}
         AND json_extract(specs_json, '$.os') IS NOT NULL
         AND TRIM(json_extract(specs_json, '$.os')) != ''
       ORDER BY value COLLATE NOCASE`
      )
      .all(...catParams) as unknown as Array<{ value: string }>;

    return {
      brands: brands.map((row) => row.value).filter(Boolean),
      ramOptions: sortCapacity(rams.map((row) => row.value).filter(Boolean)),
      storageOptions: sortCapacity(storages.map((row) => row.value).filter(Boolean)),
      osOptions: oses.map((row) => row.value).filter(Boolean),
    };
  }

  suggestActive(queryText: string, limit = 7): ProductSuggestion[] {
    const clean = (queryText || '').trim();
    if (clean.length < 2) return [];
    const safeLimit = Math.min(10, Math.max(1, Math.round(limit) || 7));
    const where: string[] = ['is_active = 1'];
    const params: SQLInputValue[] = [];
    appendProductSearchClauses({
      search: clean,
      tableAlias: '',
      ftsColumns: ['title', 'subtitle', 'brand', 'sku', 'category', 'specs_json'],
      likeColumns: ['title', 'subtitle', 'brand', 'sku', 'category', 'specs_json'],
      where,
      params,
    });
    const rows = this.db
      .prepare(
        `SELECT id, slug, title, brand, category, price, discount_price, stock, image_url, images_json
         FROM products
         WHERE ${where.join(' AND ')}
         ORDER BY is_featured DESC, CASE WHEN stock > 0 THEN 0 ELSE 1 END ASC, rating_avg DESC, id DESC
         LIMIT ?`
      )
      .all(...params, safeLimit) as unknown as Array<{
      id: number;
      slug: string;
      title: string;
      brand: string;
      category: ProductCategory;
      price: number;
      discount_price: number | null;
      stock: number;
      image_url: string;
      images_json: string;
    }>;

    const flashMap = this.getActiveFlashMap();
    return rows.map((r) => {
      let primaryImage = r.image_url;
      try {
        const parsed = JSON.parse(r.images_json || '[]');
        if (Array.isArray(parsed) && typeof parsed[0] === 'string' && parsed[0].trim()) {
          primaryImage = parsed[0];
        }
      } catch {
        // ignore malformed json
      }
      return {
        id: r.id,
        slug: r.slug,
        title: r.title,
        brand: r.brand,
        category: r.category,
        price: r.price,
        discountPrice: r.discount_price,
        flashSale: flashMap.get(r.id) || null,
        imageUrl: primaryImage,
        stock: r.stock,
      };
    });
  }

  getOverviewCounts(): {
    totalProducts: number;
    lowStockProducts: number;
    outOfStockProducts: number;
  } {
    const row = this.db
      .prepare(
        `SELECT
          COUNT(*) AS totalProducts,
          COALESCE(SUM(CASE WHEN stock > 0 AND stock <= low_stock_threshold THEN 1 ELSE 0 END), 0) AS lowStockProducts,
          COALESCE(SUM(CASE WHEN stock <= 0 THEN 1 ELSE 0 END), 0) AS outOfStockProducts
         FROM products`
      )
      .get() as {
      totalProducts: number;
      lowStockProducts: number;
      outOfStockProducts: number;
    };
    return row;
  }

  listPaginatedForAdmin(query: AdminProductsQuery = {}): PaginatedResult<Product> {
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 12));
    const whereClauses: string[] = [];
    const params: SQLInputValue[] = [];

    const search = typeof query.search === 'string' ? query.search.trim() : '';
    if (search) {
      appendProductSearchClauses({
        search,
        tableAlias: '',
        ftsColumns: ['title', 'sku', 'brand', 'category', 'warehouse_location'],
        likeColumns: ['title', 'sku', 'brand', 'category', 'warehouse_location'],
        where: whereClauses,
        params,
      });
    }

    if (query.stockFilter === 'in_stock') {
      whereClauses.push('stock > low_stock_threshold');
    } else if (query.stockFilter === 'low') {
      whereClauses.push('stock > 0 AND stock <= low_stock_threshold');
    } else if (query.stockFilter === 'out') {
      whereClauses.push('stock <= 0');
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM products ${whereSql}`)
      .get(...params) as { cnt: number };
    const total = countRow.cnt;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(totalPages, Math.max(1, Number(query.page) || 1));
    const offset = (page - 1) * pageSize;

    const sortExpr =
      query.sortBy && query.sortBy in PRODUCT_SORT_COLUMNS
        ? PRODUCT_SORT_COLUMNS[query.sortBy]
        : 'created_at';
    const sortDir = query.sortDir === 'asc' ? 'ASC' : 'DESC';

    const rows = this.db
      .prepare(
        `SELECT * FROM products ${whereSql}
         ORDER BY ${sortExpr} ${sortDir}, id DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, offset) as unknown as RawProductRow[];

    const flashMap = this.getActiveFlashMap();
    return {
      items: rows.map((row) => mapProduct(row, flashMap.get(row.id) || null, true)),
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  findById(id: number): Product | null {
    const row = this.db
      .prepare('SELECT * FROM products WHERE id = ? LIMIT 1')
      .get(id) as unknown as RawProductRow | undefined;
    if (!row) return null;
    const flashMap = this.getActiveFlashMap();
    return mapProduct(row, flashMap.get(row.id) || null);
  }

  findByIdForAdmin(id: number): Product | null {
    const row = this.db
      .prepare('SELECT * FROM products WHERE id = ? LIMIT 1')
      .get(id) as unknown as RawProductRow | undefined;
    if (!row) return null;
    const flashMap = this.getActiveFlashMap();
    return mapProduct(row, flashMap.get(row.id) || null, true);
  }

  findManyByIds(ids: number[], includeInactive = false): Product[] {
    const uniqueIds = Array.from(
      new Set(ids.filter((id): id is number => Number.isSafeInteger(id) && id > 0))
    );
    if (uniqueIds.length === 0) return [];

    const rows: RawProductRow[] = [];
    const visibilityFilter = includeInactive ? '' : ' AND is_active = 1';

    // Keep batches below SQLite's conservative bind-parameter limit.
    for (let offset = 0; offset < uniqueIds.length; offset += 800) {
      const batch = uniqueIds.slice(offset, offset + 800);
      const placeholders = batch.map(() => '?').join(', ');
      const batchRows = this.db
        .prepare(`SELECT * FROM products WHERE id IN (${placeholders})${visibilityFilter}`)
        .all(...batch) as unknown as RawProductRow[];
      rows.push(...batchRows);
    }

    const rowsById = new Map(rows.map((row) => [row.id, row]));
    const flashMap = this.getActiveFlashMap();

    // Preserve the requested order (e.g. bookmark or campaign order), while dropping missing IDs.
    return uniqueIds.flatMap((id) => {
      const row = rowsById.get(id);
      return row ? [mapProduct(row, flashMap.get(id) || null)] : [];
    });
  }

  findBySlugOrId(slugOrId: string): Product | null {
    const clean = slugOrId.trim();
    if (/^\d+$/.test(clean)) {
      return this.findById(Number(clean));
    }
    const row = this.db
      .prepare('SELECT * FROM products WHERE slug = ? LIMIT 1')
      .get(clean) as unknown as RawProductRow | undefined;
    if (!row) return null;
    const flashMap = this.getActiveFlashMap();
    return mapProduct(row, flashMap.get(row.id) || null);
  }

  findBySku(sku: string): Product | null {
    const row = this.db
      .prepare('SELECT * FROM products WHERE sku = ? LIMIT 1')
      .get(sku.trim()) as unknown as RawProductRow | undefined;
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
    costPrice?: number | null;
    profitMarginPercent?: number | null;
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
          price, discount_price, cost_price, profit_margin_percent,
          stock, low_stock_threshold, warehouse_location,
          image_url, images_json, specs_json, rating_avg, review_count, is_featured, is_active,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?)`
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
        input.costPrice !== undefined && input.costPrice !== null
          ? Math.round(input.costPrice)
          : null,
        input.profitMarginPercent !== undefined && input.profitMarginPercent !== null
          ? Math.round(input.profitMarginPercent * 100) / 100
          : null,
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

    const created = this.findByIdForAdmin(Number(res.lastInsertRowid));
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
      costPrice: number | null;
      profitMarginPercent: number | null;
      stock: number;
      lowStockThreshold: number;
      warehouseLocation: string;
      images: string[];
      specs: ProductSpecs;
      isFeatured: boolean;
      isActive: boolean;
    }>
  ): Product | null {
    const existing = this.findByIdForAdmin(id);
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
          cost_price = ?, profit_margin_percent = ?,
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
        updates.costPrice !== undefined
          ? updates.costPrice !== null
            ? Math.round(updates.costPrice)
            : null
          : (existing.costPrice ?? null),
        updates.profitMarginPercent !== undefined
          ? updates.profitMarginPercent !== null
            ? Math.round(updates.profitMarginPercent * 100) / 100
            : null
          : (existing.profitMarginPercent ?? null),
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
        updates.isFeatured !== undefined
          ? updates.isFeatured
            ? 1
            : 0
          : existing.isFeatured
            ? 1
            : 0,
        updates.isActive !== undefined ? (updates.isActive ? 1 : 0) : existing.isActive ? 1 : 0,
        now,
        id
      );

    return this.findByIdForAdmin(id);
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
        lowStockThreshold !== undefined
          ? Math.max(1, Math.round(lowStockThreshold))
          : existing.lowStockThreshold,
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
         WHERE product_id = ? AND moderation_status = 'approved'`
      )
      .get(productId) as { cnt: number; avg_rating: number };

    const rounded = stats.cnt > 0 ? Math.round(stats.avg_rating * 10) / 10 : 0;
    this.db
      .prepare('UPDATE products SET rating_avg = ?, review_count = ? WHERE id = ?')
      .run(rounded, stats.cnt, productId);
  }
}
