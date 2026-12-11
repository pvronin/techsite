import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { ENV } from './server/config/env';
import { getDatabase } from './server/db/sqlite';
import { seedInitialData } from './server/db/seed';
import { SqliteUserRepository } from './server/repositories/user.repository';
import { SqliteProductRepository } from './server/repositories/product.repository';
import { SqliteReviewRepository } from './server/repositories/review.repository';
import { SqliteBookmarkRepository } from './server/repositories/bookmark.repository';
import { SqliteOrderRepository } from './server/repositories/order.repository';
import { SqliteInventoryRepository } from './server/repositories/inventory.repository';
import { SqliteSettingsRepository } from './server/repositories/settings.repository';
import { SqliteTaxonomyRepository } from './server/repositories/taxonomy.repository';
import { SqliteCouponRepository } from './server/repositories/coupon.repository';
import { SqliteContactRepository } from './server/repositories/contact.repository';
import { SqliteAddressRepository } from './server/repositories/address.repository';
import { SqliteAlertRepository } from './server/repositories/alert.repository';
import { SqliteCampaignRepository } from './server/repositories/campaign.repository';
import { SqliteSupportRepository } from './server/repositories/support.repository';
import { SqliteBannerRepository } from './server/repositories/banner.repository';
import { SqliteAuditRepository } from './server/repositories/audit.repository';
import { createAuthMiddleware, csrfOriginGuard } from './server/middleware/auth.middleware';
import { createAuthRouter } from './server/controllers/auth.controller';
import { createProductsRouter } from './server/controllers/products.controller';
import { createBookmarksRouter } from './server/controllers/bookmarks.controller';
import { createReviewsRouter } from './server/controllers/reviews.controller';
import { createOrdersRouter } from './server/controllers/orders.controller';
import { createWarehouseRouter } from './server/controllers/warehouse.controller';
import { createAdminRouter } from './server/controllers/admin.controller';
import { createSettingsRouter } from './server/controllers/settings.controller';
import { createPublicRouter } from './server/controllers/public.controller';
import { createAlertsRouter } from './server/controllers/alerts.controller';
import { createSupportRouter } from './server/controllers/support.controller';
import { parseUrlToRoute } from './src/shared/routing';
import { getEffectivePrice } from './src/shared/catalog';

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function injectSeoMeta(
  html: string,
  reqPath: string,
  baseUrl: string,
  deps: {
    productRepo: SqliteProductRepository;
    taxonomyRepo: SqliteTaxonomyRepository;
    settingsRepo: SqliteSettingsRepository;
  }
): string {
  const settings = deps.settingsRepo.getSettings();
  const siteName = settings.storeName || 'آواتک';
  const parsed = parseUrlToRoute(reqPath);
  const canonicalUrl = `${baseUrl}${reqPath === '/' ? '/' : reqPath.replace(/\/+$/, '')}`;

  let title = `${siteName} | فروشگاه تخصصی لپ‌تاپ، موبایل و لوازم جانبی`;
  let description =
    'فروشگاه تخصصی خرید و فروش لپ‌تاپ، موبایل و لوازم جانبی با گارانتی اصالت، بررسی تخصصی کاربران و موجودی لحظه‌ای.';
  let ogImage = `${baseUrl}/src/assets/images/hero_tech_studio_1796758617619.jpg`;
  const jsonLd: Record<string, unknown>[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: siteName,
      url: baseUrl,
      logo: ogImage,
    },
  ];

  if (parsed.view === 'store') {
    title = `فروشگاه و کاتالوگ محصولات | ${siteName}`;
    description = 'مشاهده، مقایسه و فیلتر تخصصی لپ‌تاپ، موبایل و لوازم جانبی بر اساس برند، رم، حافظه و قیمت.';
  } else if (parsed.view === 'deals') {
    title = `تخفیف‌های ویژه زمان‌دار | ${siteName}`;
    description = `جشنواره‌های تخفیف گروهی و فروش شگفت‌انگیز زمان‌دار با قیمت مصوب در ${siteName}.`;
  } else if (parsed.view === 'category') {
    const cat = deps.taxonomyRepo.listCategories(false).find((c) => c.slug === parsed.categorySlug);
    if (cat) {
      title = `خرید ${cat.name} با گارانتی رسمی | ${siteName}`;
      description = cat.description || `مشاهده و مقایسه جدیدترین مدل‌های ${cat.name} در فروشگاه ${siteName}.`;
    }
  } else if (parsed.view === 'product') {
    const product = deps.productRepo.findBySlugOrId(parsed.slugOrId);
    if (product && product.isActive) {
      const effectivePrice = getEffectivePrice(product);
      title = `${product.title} | ${siteName}`;
      description = product.subtitle || product.description.slice(0, 155);
      const firstImg = product.images[0] || product.imageUrl;
      if (firstImg) {
        ogImage = firstImg.startsWith('http') ? firstImg : `${baseUrl}${firstImg}`;
      }
      jsonLd.push({
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.title,
        description: product.description,
        sku: product.sku,
        image: product.images.map((img) => (img.startsWith('http') ? img : `${baseUrl}${img}`)),
        brand: {
          '@type': 'Brand',
          name: product.brand,
        },
        offers: {
          '@type': 'Offer',
          url: canonicalUrl,
          priceCurrency: 'IRR',
          price: effectivePrice * 10,
          availability:
            product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
        },
        ...(product.reviewCount > 0
          ? {
              aggregateRating: {
                '@type': 'AggregateRating',
                ratingValue: product.ratingAvg,
                reviewCount: product.reviewCount,
                bestRating: 5,
                worstRating: 0,
              },
            }
          : {}),
      });
    }
  } else if (parsed.view === 'compare') {
    title = `مقایسه هم‌زمان دو محصول | ${siteName}`;
    description = `مقایسه دقیق مشخصات فنی، پردازنده، رم، قیمت و امتیاز کاربران دو محصول در فروشگاه ${siteName}.`;
  } else if (parsed.view === 'about') {
    title = `درباره ما و تضمین اصالت | ${siteName}`;
    description = `آشنایی با استانداردهای کنترل کیفیت، گارانتی رسمی و زیرساخت لجستیک و انبارداری هوشمند ${siteName}.`;
  } else if (parsed.view === 'contact') {
    title = `تماس با ما و پشتیبانی تخصصی | ${siteName}`;
    description = `ارسال پیام، مشاوره پیش از خرید لپ‌تاپ و موبایل و پیگیری پشتیبانی مشتریان در ${siteName}.`;
  } else if (parsed.view === 'not_found') {
    title = `۴۰۴ — صفحه مورد نظر یافت نشد | ${siteName}`;
    description = `صفحه درخواستی شما در ${siteName} یافت نشد.`;
  }

  const safeTitle = escapeHtmlAttr(title);
  const safeDesc = escapeHtmlAttr(description);
  const safeCanon = escapeHtmlAttr(canonicalUrl);
  const safeImg = escapeHtmlAttr(ogImage);
  const ldScript = `<script id="avatech-ssr-jsonld" type="application/ld+json">${JSON.stringify(
    jsonLd.length === 1 ? jsonLd[0] : jsonLd
  ).replace(/</g, '\\u003c')}</script>`;

  let out = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  out = out.replace(
    /<meta name="description" content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${safeDesc}" />`
  );
  out = out.replace(
    /<meta property="og:title" content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${safeTitle}" />`
  );
  out = out.replace(
    /<meta property="og:description" content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${safeDesc}" />`
  );

  const extraHead = `
    <link rel="canonical" href="${safeCanon}" />
    <meta property="og:url" content="${safeCanon}" />
    <meta property="og:image" content="${safeImg}" />
    ${ldScript}
  `;
  return out.replace('</head>', `${extraHead}\n  </head>`);
}

async function bootstrap() {
  const db = getDatabase();
  seedInitialData(db, { includeDemoData: ENV.NODE_ENV !== 'production' });

  const userRepo = new SqliteUserRepository(db);
  const productRepo = new SqliteProductRepository(db);
  const reviewRepo = new SqliteReviewRepository(db);
  const bookmarkRepo = new SqliteBookmarkRepository(db);
  const orderRepo = new SqliteOrderRepository(db);
  const inventoryRepo = new SqliteInventoryRepository(db);
  const settingsRepo = new SqliteSettingsRepository(db);
  const taxonomyRepo = new SqliteTaxonomyRepository(db);
  const couponRepo = new SqliteCouponRepository(db);
  const contactRepo = new SqliteContactRepository(db);
  const addressRepo = new SqliteAddressRepository(db);
  const alertRepo = new SqliteAlertRepository(db);
  const campaignRepo = new SqliteCampaignRepository(db);
  const supportRepo = new SqliteSupportRepository(db);
  const bannerRepo = new SqliteBannerRepository(db);
  const auditRepo = new SqliteAuditRepository(db);

  const uploadsDir = path.resolve(process.cwd(), 'data/uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  const app = express();
  app.set('trust proxy', 1);

  // Larger payload limit only for image upload endpoint
  app.use('/api/admin/upload', express.json({ limit: '5mb' }));
  app.use(express.json({ limit: '1mb' }));

  app.use(
    '/uploads',
    (_req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      next();
    },
    express.static(uploadsDir, { maxAge: '365d', immutable: true })
  );

  app.use('/api', csrfOriginGuard);
  app.use('/api', createAuthMiddleware(userRepo));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api', createPublicRouter(taxonomyRepo, contactRepo, campaignRepo, bannerRepo));
  app.use('/api', createAlertsRouter(alertRepo, productRepo));
  app.use('/api/support', createSupportRouter(supportRepo));
  app.use('/api/auth', createAuthRouter(userRepo, settingsRepo, addressRepo));
  app.use(
    '/api/products',
    createProductsRouter(productRepo, reviewRepo, bookmarkRepo, taxonomyRepo, campaignRepo)
  );
  app.use('/api/bookmarks', createBookmarksRouter(bookmarkRepo, productRepo));
  app.use('/api', createReviewsRouter(reviewRepo, productRepo));
  app.use(
    '/api/orders',
    createOrdersRouter(db, orderRepo, productRepo, inventoryRepo, settingsRepo, couponRepo)
  );
  app.use(
    '/api/warehouse',
    createWarehouseRouter(db, productRepo, inventoryRepo, orderRepo, alertRepo)
  );
  app.use(
    '/api/admin',
    createAdminRouter(
      db,
      userRepo,
      productRepo,
      reviewRepo,
      orderRepo,
      inventoryRepo,
      settingsRepo,
      taxonomyRepo,
      couponRepo,
      contactRepo,
      alertRepo,
      campaignRepo,
      supportRepo,
      bannerRepo,
      auditRepo
    )
  );
  app.use('/api/settings', createSettingsRouter(settingsRepo));

  // SEO Crawling Endpoints
  app.get('/robots.txt', (req, res) => {
    const baseUrl = ENV.APP_URL || `${req.protocol}://${req.get('host')}`;
    const lines = [
      'User-agent: *',
      'Allow: /',
      'Disallow: /admin',
      'Disallow: /warehouse',
      'Disallow: /profile',
      'Disallow: /orders',
      'Disallow: /bookmarks',
      'Disallow: /api/',
      `Sitemap: ${baseUrl}/sitemap.xml`,
    ];
    res.type('text/plain').send(lines.join('\n'));
  });

  app.get('/sitemap.xml', (req, res) => {
    const baseUrl = ENV.APP_URL || `${req.protocol}://${req.get('host')}`;
    const categories = taxonomyRepo.listCategories(false);
    const products = productRepo.listAll(false);

    type SitemapUrl = {
      loc: string;
      priority: string;
      lastmod: string;
      images?: Array<{ loc: string; title: string }>;
    };

    const staticUrls: SitemapUrl[] = [
      '/',
      '/shop',
      '/deals',
      '/compare',
      '/about',
      '/contact',
    ].map((p) => ({
      loc: `${baseUrl}${p}`,
      priority: p === '/' ? '1.0' : '0.8',
      lastmod: new Date().toISOString().slice(0, 10),
    }));

    const catUrls: SitemapUrl[] = categories.map((c) => ({
      loc: `${baseUrl}/category/${encodeURIComponent(c.slug)}`,
      priority: '0.8',
      lastmod: new Date().toISOString().slice(0, 10),
    }));

    const prodUrls: SitemapUrl[] = products.map((p) => ({
      loc: `${baseUrl}/product/${encodeURIComponent(p.slug)}`,
      priority: '0.9',
      lastmod: p.updatedAt.slice(0, 10),
      images: (p.images.length > 0 ? p.images : [p.imageUrl])
        .filter(Boolean)
        .map((img) => ({
          loc: img.startsWith('http') ? img : `${baseUrl}${img.startsWith('/') ? '' : '/'}${img}`,
          title: p.title,
        })),
    }));

    const xmlItems = [...staticUrls, ...catUrls, ...prodUrls]
      .map((u) => {
        const imageTags =
          u.images && u.images.length > 0
            ? '\n' +
              u.images
                .map(
                  (im) =>
                    `    <image:image>\n      <image:loc>${escapeXml(im.loc)}</image:loc>\n      <image:title>${escapeXml(im.title)}</image:title>\n    </image:image>`
                )
                .join('\n')
            : '';
        return `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n    <priority>${u.priority}</priority>${imageTags}\n  </url>`;
      })
      .join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${xmlItems}\n</urlset>`;
    res.type('application/xml').send(xml);
  });

  const seoDeps = { productRepo, taxonomyRepo, settingsRepo };

  const getStatusForRoute = (reqPath: string): number => {
    const parsed = parseUrlToRoute(reqPath);
    if (parsed.view === 'not_found') return 404;
    if (parsed.view === 'product') {
      const p = productRepo.findBySlugOrId(parsed.slugOrId);
      if (!p || !p.isActive) return 404;
    }
    if (parsed.view === 'category') {
      const cat = taxonomyRepo.listCategories(false).find((c) => c.slug === parsed.categorySlug);
      if (!cat) return 404;
    }
    return 200;
  };

  if (ENV.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });

    app.use(async (req, res, next) => {
      if (
        req.method !== 'GET' ||
        req.path.startsWith('/api') ||
        req.path.startsWith('/uploads') ||
        req.path.startsWith('/@') ||
        req.path.startsWith('/src/') ||
        req.path.startsWith('/node_modules/') ||
        Boolean(path.extname(req.path))
      ) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        const template = fs.readFileSync(indexPath, 'utf-8');
        const baseUrl = ENV.APP_URL || `${req.protocol}://${req.get('host')}`;
        const withSeo = injectSeoMeta(template, req.path, baseUrl, seoDeps);
        const transformed = await vite.transformIndexHtml(req.originalUrl, withSeo);
        const statusCode = getStatusForRoute(req.path);
        res.status(statusCode).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(transformed);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('/{*splat}', (req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        const raw = fs.readFileSync(indexFile, 'utf-8');
        const baseUrl = ENV.APP_URL || `${req.protocol}://${req.get('host')}`;
        const withSeo = injectSeoMeta(raw, req.path, baseUrl, seoDeps);
        const statusCode = getStatusForRoute(req.path);
        res.status(statusCode).set({ 'Content-Type': 'text/html; charset=utf-8' }).send(withSeo);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  const bindHost = ENV.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1';
  app.listen(ENV.PORT, bindHost, () => {
    console.log(`AvaTech server listening on http://${bindHost}:${ENV.PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
