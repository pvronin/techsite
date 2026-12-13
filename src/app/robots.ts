import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { ENV } from '../../server/config/env';

export const dynamic = 'force-dynamic';

export default async function robots(): Promise<MetadataRoute.Robots> {
  let baseUrl = ENV.APP_URL;
  if (!baseUrl) {
    const hdrs = await headers();
    const host = hdrs.get('x-forwarded-host') || hdrs.get('host');
    const proto = hdrs.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'http';
    baseUrl = host ? `${proto}://${host}` : 'http://localhost:3000';
  }
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/warehouse', '/profile', '/orders', '/bookmarks', '/api/'],
      },
    ],
    sitemap: `${baseUrl.replace(/\/+$/, '')}/sitemap.xml`,
  };
}
