import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';

export type SupplierSourceType = 'website' | 'telegram_public' | 'manual';

export interface SupplierCatalogItem {
  externalId: string;
  sourceUrl: string;
  title: string;
  description: string;
  supplierPrice: number | null;
  stockQuantity: number | null;
  isInStock: boolean | null;
  thumbnailUrl: string;
  currency: string;
  rawData: Record<string, unknown>;
}

export interface SupplierFetcherConfig {
  id: number;
  name: string;
  websiteUrl: string;
  sourceType: SupplierSourceType;
  sourceConfig: { maxProducts?: number; channelUrl?: string };
}

const USER_AGENT = 'Mozilla/5.0 (compatible; AvaTechCatalogSync/1.0)';
const MAX_RESPONSE_BYTES = 10 * 1024 * 1024;

function isBlockedIpv4(address: string): boolean {
  const values = address.split('.').map(Number);
  if (
    values.length !== 4 ||
    values.some((value) => !Number.isInteger(value) || value < 0 || value > 255)
  ) {
    return true;
  }
  const [a, b, c] = values;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 0 || b === 168)) ||
    (a === 198 && (b === 18 || b === 19 || b === 51)) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224
  );
}

function isBlockedAddress(address: string): boolean {
  const version = net.isIP(address);
  if (version === 4) return isBlockedIpv4(address);
  if (version !== 6) return true;

  const normalized = address.toLowerCase();
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.slice('::ffff:'.length);
    if (net.isIP(mapped) === 4) return isBlockedIpv4(mapped);
  }
  return (
    normalized === '::' ||
    normalized === '::1' ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    /^fe[89ab]/i.test(normalized) ||
    normalized.startsWith('ff')
  );
}

export async function assertSafeExternalUrl(value: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('آدرس منبع معتبر نیست.');
  }

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('فقط نشانی‌های HTTP و HTTPS پشتیبانی می‌شوند.');
  }
  if (url.username || url.password) {
    throw new Error('نشانی دارای اطلاعات ورود قابل استفاده نیست.');
  }

  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new Error('نشانی محلی یا شبکه داخلی مجاز نیست.');
  }

  const ipVersion = net.isIP(hostname);
  if (ipVersion > 0) {
    if (isBlockedAddress(hostname)) throw new Error('IP خصوصی یا رزروشده مجاز نیست.');
  } else {
    let addresses: Array<{ address: string; family: number }>;
    try {
      addresses = await dns.lookup(hostname, { all: true, verbatim: true });
    } catch {
      throw new Error('دامنه منبع به IP معتبر resolve نشد.');
    }
    if (!addresses.length || addresses.some((entry) => isBlockedAddress(entry.address))) {
      throw new Error('دامنه منبع به یک IP خصوصی یا رزروشده اشاره می‌کند.');
    }
  }

  return url;
}

async function safeFetch(
  input: string,
  accept = 'text/html,application/json,application/xml;q=0.9,*/*;q=0.8'
): Promise<{ response: Response; url: URL }> {
  let current = await assertSafeExternalUrl(input);

  for (let redirects = 0; redirects <= 4; redirects += 1) {
    const response = await fetch(current, {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: accept,
        'Accept-Language': 'fa-IR,fa;q=0.9,en;q=0.7',
      },
      signal: AbortSignal.timeout(18_000),
    });

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      await response.body?.cancel().catch(() => {});
      if (!location) throw new Error('مقصد ریدایرکت مشخص نشده است.');
      current = await assertSafeExternalUrl(new URL(location, current).toString());
      continue;
    }

    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw new Error('دریافت اطلاعات ناموفق بود (HTTP ' + response.status + ').');
    }

    const contentLength = Number(response.headers.get('content-length') || 0);
    if (contentLength > MAX_RESPONSE_BYTES) {
      await response.body?.cancel().catch(() => {});
      throw new Error('حجم پاسخ منبع بیش از حد مجاز است.');
    }
    return { response, url: current };
  }

  throw new Error('تعداد ریدایرکت‌های منبع بیش از حد مجاز است.');
}

async function fetchText(url: string, accept?: string): Promise<{ text: string; url: URL }> {
  const result = await safeFetch(url, accept);
  const text = await result.response.text();
  if (Buffer.byteLength(text, 'utf8') > MAX_RESPONSE_BYTES) {
    throw new Error('حجم متن دریافتی بیش از حد مجاز است.');
  }
  return { text, url: result.url };
}

function normalizeDigits(value: unknown): string {
  return String(value ?? '')
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
}

function stripHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseLocalizedPrice(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const normalized = normalizeDigits(value)
    .replace(/[٬,\s]/g, '')
    .replace(/[^\d.]/g, '');
  if (!normalized || normalized === '.') return null;
  const price = Number(normalized);
  if (!Number.isFinite(price) || price <= 0) return null;
  return Math.round(price);
}

function safeHttpUrl(value: unknown, baseUrl: string): string {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value, baseUrl);
    if (!['http:', 'https:'].includes(url.protocol)) return '';
    return url.toString().slice(0, 1000);
  } catch {
    return '';
  }
}

function extractMetaTags(html: string): Record<string, string> {
  const result: Record<string, string> = {};
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  for (const tag of tags) {
    const attributes: Record<string, string> = {};
    const attrPattern = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
    let match: RegExpExecArray | null;
    while ((match = attrPattern.exec(tag))) {
      attributes[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? '';
    }
    const key = attributes.property || attributes.name || '';
    if (key && attributes.content) result[key.toLowerCase()] = attributes.content;
  }
  return result;
}

function readStockStatus(value: unknown): boolean | null {
  const text = String(value ?? '');
  if (/OutOfStock|SoldOut|Discontinued|ناموجود|اتمام موجودی|فروخته شده/i.test(text)) return false;
  if (/InStock|LimitedAvailability|PreOrder|موجود در انبار|موجود است|آماده ارسال/i.test(text))
    return true;
  return null;
}

function readJsonLdProducts(html: string, pageUrl: string): SupplierCatalogItem[] {
  const scripts = [
    ...html.matchAll(
      /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
    ),
  ];
  const products: SupplierCatalogItem[] = [];

  const visit = (node: unknown): void => {
    if (!node) return;
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (typeof node !== 'object') return;
    const record = node as Record<string, unknown>;
    const rawType = record['@type'];
    const types = Array.isArray(rawType) ? rawType : [rawType];

    if (types.some((type) => String(type).toLowerCase() === 'product')) {
      const rawOffers = record.offers;
      const offer = Array.isArray(rawOffers)
        ? (rawOffers[0] as Record<string, unknown> | undefined)
        : (rawOffers as Record<string, unknown> | undefined);
      const rawImages = Array.isArray(record.image) ? record.image : [record.image];
      const rawStock = (offer?.inventoryLevel as { value?: unknown } | undefined)?.value;
      const parsedStock = Number(normalizeDigits(rawStock));
      const title = stripHtml(record.name).slice(0, 255);

      if (title) {
        const sourceUrl = safeHttpUrl(record.url, pageUrl) || pageUrl;
        products.push({
          externalId: String(record.sku || record.productID || sourceUrl).slice(0, 300),
          sourceUrl,
          title,
          description: stripHtml(record.description).slice(0, 12_000),
          supplierPrice: parseLocalizedPrice(offer?.price ?? offer?.lowPrice),
          stockQuantity: Number.isInteger(parsedStock) && parsedStock >= 0 ? parsedStock : null,
          isInStock: readStockStatus(offer?.availability),
          thumbnailUrl: safeHttpUrl(rawImages.find(Boolean), pageUrl),
          currency: String(offer?.priceCurrency || '').slice(0, 10),
          rawData: { adapter: 'json-ld', pageUrl },
        });
      }
    }

    if (record['@graph']) visit(record['@graph']);
    if (record.mainEntity) visit(record.mainEntity);
    if (record.itemListElement) visit(record.itemListElement);
  };

  for (const script of scripts) {
    try {
      visit(JSON.parse(script[1]));
    } catch {
      // Ignore malformed structured-data blocks and continue.
    }
  }
  return products;
}

function parseProductPage(html: string, pageUrl: string): SupplierCatalogItem | null {
  const structured = readJsonLdProducts(html, pageUrl);
  if (structured.length) return structured[0];

  const meta = extractMetaTags(html);
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const priceMatch =
    html.match(/woocommerce-Price-amount[^>]*>([\s\S]*?)<\/span>/i) ||
    html.match(/(?:price|amount)[^>]{0,120}>([\s\S]*?(?:تومان|ریال|\d)[\s\S]*?)<\/[^>]+>/i);
  const plainText = stripHtml(html);
  const title = stripHtml(
    meta['og:title'] || meta['twitter:title'] || (titleMatch?.[1] ?? '')
  ).slice(0, 255);
  if (!title) return null;

  const imageCandidates: string[] = [
    meta['og:image'] || '',
    meta['og:image:secure_url'] || '',
    meta['twitter:image'] || '',
  ];
  const imageTags = html.match(/<img\b[^>]*>/gi) || [];
  for (const tag of imageTags) {
    const attrs: Record<string, string> = {};
    for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
      attrs[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? '';
    }
    const srcset = attrs.srcset || attrs['data-srcset'] || '';
    const bestSrcset =
      srcset
        .split(',')
        .map((part) => part.trim().split(/\s+/)[0])
        .filter(Boolean)
        .pop() || '';
    imageCandidates.push(
      attrs['data-large_image'] ||
        attrs['data-full'] ||
        attrs['data-src'] ||
        attrs['data-lazy-src'] ||
        attrs['data-original'] ||
        attrs.src ||
        bestSrcset
    );
  }
  const thumbnailUrl =
    imageCandidates
      .map((candidate) => safeHttpUrl(candidate, pageUrl))
      .find((candidate) => candidate && !/\.(?:svg|gif)(?:[?#]|$)/i.test(candidate)) || '';

  return {
    externalId: pageUrl,
    sourceUrl: pageUrl,
    title,
    description: stripHtml(meta.description || meta['og:description'] || '').slice(0, 12_000),
    supplierPrice: parseLocalizedPrice(meta['product:price:amount'] || priceMatch?.[1] || ''),
    stockQuantity: null,
    isInStock: readStockStatus(plainText) ?? readStockStatus(html),
    thumbnailUrl,
    currency: meta['product:price:currency'] || '',
    rawData: { adapter: 'sitemap-html', pageUrl },
  };
}

function mapWooCommerceProduct(
  product: Record<string, unknown>,
  baseUrl: string
): SupplierCatalogItem {
  const prices = (product.prices || {}) as Record<string, unknown>;
  const rawPrice = Number(prices.price);
  const minorUnit = Math.max(0, Math.min(6, Number(prices.currency_minor_unit) || 0));
  const price =
    Number.isFinite(rawPrice) && rawPrice > 0
      ? Math.round(rawPrice / Math.pow(10, minorUnit))
      : null;
  const images = Array.isArray(product.images)
    ? (product.images as Array<Record<string, unknown>>)
    : [];
  const firstImage = images[0];

  return {
    externalId: String(product.sku || product.id || product.permalink || '').slice(0, 300),
    sourceUrl: safeHttpUrl(product.permalink, baseUrl) || baseUrl,
    title: stripHtml(product.name).slice(0, 255),
    description: stripHtml(product.short_description || product.description).slice(0, 12_000),
    supplierPrice: price,
    stockQuantity:
      Number.isInteger(Number(product.stock_quantity)) && Number(product.stock_quantity) >= 0
        ? Number(product.stock_quantity)
        : null,
    isInStock:
      typeof product.is_in_stock === 'boolean'
        ? product.is_in_stock
        : readStockStatus(product.stock_status),
    thumbnailUrl: safeHttpUrl(firstImage?.src || firstImage?.thumbnail, baseUrl),
    currency: String(prices.currency_code || '').slice(0, 10),
    rawData: { adapter: 'woocommerce-store-api', sourceId: product.id ?? null },
  };
}

async function fetchWooCommerceCatalog(
  supplier: SupplierFetcherConfig,
  maxProducts: number
): Promise<SupplierCatalogItem[]> {
  const base = await assertSafeExternalUrl(supplier.websiteUrl);
  const allProducts: SupplierCatalogItem[] = [];
  const perPage = 100;

  for (let page = 1; page <= Math.ceil(maxProducts / perPage); page += 1) {
    const endpoint = new URL('/wp-json/wc/store/v1/products', base.origin);
    endpoint.searchParams.set('per_page', String(perPage));
    endpoint.searchParams.set('page', String(page));
    endpoint.searchParams.set('orderby', 'date');
    endpoint.searchParams.set('order', 'desc');

    const response = await fetchText(endpoint.toString(), 'application/json');
    const parsed: unknown = JSON.parse(response.text);
    if (!Array.isArray(parsed)) throw new Error('ساختار پاسخ WooCommerce Store API معتبر نیست.');

    const items = (parsed as Array<Record<string, unknown>>)
      .map((item) => mapWooCommerceProduct(item, base.origin))
      .filter((item) => item.title && item.externalId);

    allProducts.push(...items);
    if (parsed.length < perPage || allProducts.length >= maxProducts) break;
  }
  return allProducts.slice(0, maxProducts);
}

function extractSitemapLocations(xml: string): string[] {
  return [...xml.matchAll(/<loc>\s*([\s\S]*?)\s*<\/loc>/gi)]
    .map((match) => match[1].replace(/&amp;/g, '&').trim())
    .filter(Boolean);
}

async function fetchSitemapCatalog(
  supplier: SupplierFetcherConfig,
  maxProducts: number
): Promise<SupplierCatalogItem[]> {
  const base = await assertSafeExternalUrl(supplier.websiteUrl);
  const candidates = [
    new URL('/wp-sitemap-posts-product-1.xml', base.origin).toString(),
    new URL('/product-sitemap.xml', base.origin).toString(),
    new URL('/sitemap.xml', base.origin).toString(),
    new URL('/sitemap_index.xml', base.origin).toString(),
    new URL('/wp-sitemap.xml', base.origin).toString(),
  ];

  let productUrls: string[] = [];
  for (const sitemapUrl of candidates) {
    try {
      const response = await fetchText(sitemapUrl, 'application/xml,text/xml,*/*');
      const locations = extractSitemapLocations(response.text);
      const childSitemaps = locations.filter((value) => /\.xml(?:\?|$)/i.test(value));

      if (childSitemaps.length) {
        const productSitemaps = childSitemaps.filter((value) => /product|products/i.test(value));
        for (const childUrl of productSitemaps.slice(0, 12)) {
          try {
            const child = await fetchText(childUrl, 'application/xml,text/xml,*/*');
            productUrls.push(...extractSitemapLocations(child.text));
          } catch {
            // Continue with the remaining product sitemaps.
          }
        }
      } else {
        productUrls.push(...locations);
      }

      productUrls = [...new Set(productUrls)].filter((value) => {
        try {
          const parsed = new URL(value);
          return (
            parsed.origin === base.origin &&
            !/\.xml(?:\?|$)/i.test(parsed.pathname) &&
            !/\/(category|tag|brand|author)\//i.test(parsed.pathname)
          );
        } catch {
          return false;
        }
      });
      if (productUrls.length) break;
    } catch {
      // Try the next conventional sitemap path.
    }
  }

  const urls = productUrls.slice(0, maxProducts);
  if (!urls.length) throw new Error('نقشه محصولات قابل خواندن پیدا نشد.');

  const items: SupplierCatalogItem[] = [];
  let cursor = 0;
  const workers = Array.from({ length: 4 }, async () => {
    while (cursor < urls.length) {
      const current = urls[cursor];
      cursor += 1;
      try {
        const page = await fetchText(current, 'text/html');
        const item = parseProductPage(page.text, page.url.toString());
        if (item) items.push(item);
      } catch {
        // A single unavailable page does not abort the catalog scan.
      }
    }
  });
  await Promise.all(workers);

  if (!items.length) throw new Error('صفحات محصول پیدا شدند، اما داده ساختاری قابل استخراج نبود.');
  return items;
}

async function fetchPublicTelegramCatalog(
  supplier: SupplierFetcherConfig,
  maxProducts: number
): Promise<SupplierCatalogItem[]> {
  const configuredUrl = supplier.sourceConfig.channelUrl || supplier.websiteUrl;
  const parsed = await assertSafeExternalUrl(configuredUrl);
  if (!/(^|\.)t\.me$/i.test(parsed.hostname) && !/(^|\.)telegram\.me$/i.test(parsed.hostname)) {
    throw new Error('برای تلگرام باید یک نشانی t.me معتبر وارد شود.');
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  const channel = segments[0] === 's' ? segments[1] : segments[0];
  if (!channel || channel.startsWith('+') || channel.startsWith('joinchat')) {
    throw new Error(
      'لینک دعوت خصوصی تلگرام از پیش‌نمایش عمومی قابل خواندن نیست؛ برای همگام‌سازی باید کانال عمومی باشد یا دسترسی مجاز جداگانه فراهم شود.'
    );
  }

  const previewUrl = 'https://t.me/s/' + encodeURIComponent(channel);
  const page = await fetchText(previewUrl, 'text/html');
  const posts = [...page.text.matchAll(/data-post=["']([^"']+)["']/g)];
  const items: SupplierCatalogItem[] = [];

  for (let index = 0; index < posts.length && items.length < maxProducts; index += 1) {
    const start = posts[index].index ?? 0;
    const end =
      index + 1 < posts.length ? (posts[index + 1].index ?? page.text.length) : page.text.length;
    const block = page.text.slice(start, end);
    const textMatch = block.match(
      /class=["'][^"']*tgme_widget_message_text[^"']*["'][^>]*>([\s\S]*?)<\/div>/i
    );
    if (!textMatch) continue;

    const message = stripHtml(textMatch[1]);
    const priceMatch = normalizeDigits(message).match(/([\d,٬.]+)\s*(تومان|تومن|ریال)/i);
    if (!priceMatch) continue;

    const lines = message
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    const title = (
      lines.find((line) => !/([\d,٬.]+)\s*(تومان|تومن|ریال)/i.test(line)) || message
    ).slice(0, 255);
    const stockText = normalizeDigits(message);
    let isInStock: boolean | null = null;
    if (/ناموجود|اتمام موجودی|تمام شد|فروخته شد/i.test(stockText)) isInStock = false;
    else if (/موجود است|موجود میباشد|موجود|آماده ارسال/i.test(stockText)) isInStock = true;

    const postId = posts[index][1];
    const imageMatch = block.match(/<img[^>]+src=["']([^"']+)["']/i);

    items.push({
      externalId: 'telegram-' + postId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 280),
      sourceUrl: 'https://t.me/' + postId,
      title,
      description: message.slice(0, 12_000),
      supplierPrice: parseLocalizedPrice(priceMatch[1]),
      stockQuantity: null,
      isInStock,
      thumbnailUrl: safeHttpUrl(imageMatch?.[1], previewUrl),
      currency: priceMatch[2] || '',
      rawData: { adapter: 'telegram-public-preview', postId },
    });
  }

  if (!items.length) {
    throw new Error('در پست‌های عمومی قابل مشاهده، محصولی با قیمت قابل تشخیص پیدا نشد.');
  }
  return items;
}

export async function fetchSupplierCatalog(
  supplier: SupplierFetcherConfig
): Promise<SupplierCatalogItem[]> {
  if (supplier.sourceType === 'manual') {
    throw new Error('این منبع دستی است و استخراج خودکار برای آن فعال نشده است.');
  }

  const maxProducts = Math.min(1000, Math.max(1, Number(supplier.sourceConfig.maxProducts) || 300));
  if (supplier.sourceType === 'telegram_public') {
    return fetchPublicTelegramCatalog(supplier, maxProducts);
  }

  let storeApiError = '';
  try {
    const products = await fetchWooCommerceCatalog(supplier, maxProducts);
    if (products.length) return products;
    storeApiError = 'Store API محصولی برنگرداند.';
  } catch (error) {
    storeApiError = error instanceof Error ? error.message : 'Store API ناموفق بود.';
  }

  try {
    return await fetchSitemapCatalog(supplier, maxProducts);
  } catch (error) {
    const sitemapError = error instanceof Error ? error.message : 'استخراج sitemap ناموفق بود.';
    throw new Error(
      'استخراج خودکار از سایت ناموفق بود. Store API: ' +
        storeApiError +
        ' | Sitemap: ' +
        sitemapError
    );
  }
}

export async function fetchSupplierImage(url: string): Promise<Buffer> {
  const result = await safeFetch(url, 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8');
  const contentType = result.response.headers.get('content-type') || '';
  if (!contentType.toLowerCase().startsWith('image/')) {
    await result.response.body?.cancel().catch(() => {});
    throw new Error('آدرس تصویر، فایل تصویری برنگرداند.');
  }

  const declaredLength = Number(result.response.headers.get('content-length') || 0);
  if (declaredLength > 4 * 1024 * 1024) {
    await result.response.body?.cancel().catch(() => {});
    throw new Error('حجم تصویر بیش از ۴ مگابایت است.');
  }

  const buffer = Buffer.from(await result.response.arrayBuffer());
  if (!buffer.length || buffer.length > 4 * 1024 * 1024) {
    throw new Error('حجم تصویر خالی یا بیش از حد مجاز است.');
  }
  return buffer;
}

export function stableExternalId(item: SupplierCatalogItem): string {
  const explicit = String(item.externalId || '').trim();
  if (explicit) return explicit.slice(0, 300);
  return crypto
    .createHash('sha256')
    .update(item.sourceUrl || item.title)
    .digest('hex');
}
