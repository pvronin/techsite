import { NextResponse } from 'next/server';
import { ENV } from '../../../server/config/env';
import { getServerContext } from '../../../server/db/bootstrap';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const xfHost = request.headers.get('x-forwarded-host') || request.headers.get('host');
  const xfProto = request.headers.get('x-forwarded-proto') || reqUrl.protocol.replace(':', '');
  const baseUrl = (
    ENV.APP_URL || (xfHost ? `${xfProto}://${xfHost}` : reqUrl.origin)
  ).replace(/\/+$/, '');

  const { taxonomyRepo, productRepo } = getServerContext();
  const categories = taxonomyRepo.listCategories(false);
  const products = productRepo.listAll(false);

  type SitemapUrl = {
    loc: string;
    priority: string;
    lastmod: string;
    images?: Array<{ loc: string; title: string }>;
  };

  const today = new Date().toISOString().slice(0, 10);
  const staticUrls: SitemapUrl[] = ['/', '/shop', '/deals', '/compare', '/about', '/contact'].map(
    (p) => ({
      loc: `${baseUrl}${p}`,
      priority: p === '/' ? '1.0' : '0.8',
      lastmod: today,
    })
  );

  const catUrls: SitemapUrl[] = categories.map((c) => ({
    loc: `${baseUrl}/category/${encodeURIComponent(c.slug)}`,
    priority: '0.8',
    lastmod: today,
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

  return new NextResponse(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
}
