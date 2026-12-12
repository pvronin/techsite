import { NextResponse } from 'next/server';
import { getServerContext } from '../db/bootstrap';
import { createAuthMiddleware, csrfOriginGuard } from '../middleware/auth.middleware';
import { createAdminRouter } from '../controllers/admin.controller';
import { createAlertsRouter } from '../controllers/alerts.controller';
import { createAuthRouter } from '../controllers/auth.controller';
import { createBookmarksRouter } from '../controllers/bookmarks.controller';
import { createOrdersRouter } from '../controllers/orders.controller';
import { createProductsRouter } from '../controllers/products.controller';
import { createPublicRouter } from '../controllers/public.controller';
import { createReviewsRouter } from '../controllers/reviews.controller';
import { createSettingsRouter } from '../controllers/settings.controller';
import { createSupportRouter } from '../controllers/support.controller';
import { createWarehouseRouter } from '../controllers/warehouse.controller';
import {
  createMiniResponse,
  runHandlerChain,
  type Request as MiniRequest,
  type Router,
} from './mini-router';

interface MountedRouter {
  prefix: string;
  router: Router;
}

let cachedMounts: MountedRouter[] | null = null;
let cachedAuthMiddleware: ReturnType<typeof createAuthMiddleware> | null = null;

function getMounts(): MountedRouter[] {
  const ctx = getServerContext();
  if (!cachedAuthMiddleware) {
    cachedAuthMiddleware = createAuthMiddleware(ctx.userRepo);
  }
  if (!cachedMounts) {
    cachedMounts = [
      {
        prefix: '/api',
        router: createPublicRouter(ctx.taxonomyRepo, ctx.contactRepo, ctx.campaignRepo, ctx.bannerRepo),
      },
      {
        prefix: '/api',
        router: createAlertsRouter(ctx.alertRepo, ctx.productRepo),
      },
      {
        prefix: '/api/support',
        router: createSupportRouter(ctx.supportRepo),
      },
      {
        prefix: '/api/auth',
        router: createAuthRouter(ctx.userRepo, ctx.settingsRepo, ctx.addressRepo),
      },
      {
        prefix: '/api/products',
        router: createProductsRouter(
          ctx.productRepo,
          ctx.reviewRepo,
          ctx.bookmarkRepo,
          ctx.taxonomyRepo,
          ctx.campaignRepo
        ),
      },
      {
        prefix: '/api/bookmarks',
        router: createBookmarksRouter(ctx.bookmarkRepo, ctx.productRepo),
      },
      {
        prefix: '/api',
        router: createReviewsRouter(ctx.reviewRepo, ctx.productRepo),
      },
      {
        prefix: '/api/orders',
        router: createOrdersRouter(
          ctx.db,
          ctx.orderRepo,
          ctx.productRepo,
          ctx.inventoryRepo,
          ctx.settingsRepo,
          ctx.couponRepo
        ),
      },
      {
        prefix: '/api/warehouse',
        router: createWarehouseRouter(
          ctx.db,
          ctx.productRepo,
          ctx.inventoryRepo,
          ctx.orderRepo,
          ctx.alertRepo
        ),
      },
      {
        prefix: '/api/admin',
        router: createAdminRouter(
          ctx.db,
          ctx.userRepo,
          ctx.productRepo,
          ctx.reviewRepo,
          ctx.orderRepo,
          ctx.inventoryRepo,
          ctx.settingsRepo,
          ctx.taxonomyRepo,
          ctx.couponRepo,
          ctx.contactRepo,
          ctx.alertRepo,
          ctx.campaignRepo,
          ctx.supportRepo,
          ctx.bannerRepo,
          ctx.auditRepo
        ),
      },
      {
        prefix: '/api/settings',
        router: createSettingsRouter(ctx.settingsRepo),
      },
    ];
  }
  return cachedMounts;
}

function buildResponse(res: ReturnType<typeof createMiniResponse>): NextResponse {
  const nextRes = NextResponse.json(res.body ?? {}, { status: res.statusCode });
  for (const [k, v] of res.headerPairs) {
    if (k.toLowerCase() === 'set-cookie') {
      nextRes.headers.append('Set-Cookie', v);
    } else {
      nextRes.headers.set(k, v);
    }
  }
  return nextRes;
}

function matchesPrefix(pathname: string, prefix: string): boolean {
  if (prefix === '/') return true;
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export async function handleApiRequest(request: globalThis.Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const method = request.method.toUpperCase();

  if (pathname === '/api/health' && method === 'GET') {
    getServerContext();
    return NextResponse.json({ ok: true });
  }

  const maxBytes = pathname === '/api/admin/upload' ? 5 * 1024 * 1024 : 1024 * 1024;
  let parsedBody: unknown = {};
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    const rawText = await request.text();
    if (Buffer.byteLength(rawText, 'utf8') > maxBytes) {
      return NextResponse.json({ error: 'حجم درخواست بیش از حد مجاز است' }, { status: 413 });
    }
    if (rawText.trim()) {
      try {
        parsedBody = JSON.parse(rawText);
      } catch {
        return NextResponse.json({ error: 'بدنه JSON درخواست نامعتبر است' }, { status: 400 });
      }
    }
  }

  const headersObj: Record<string, string | undefined> = {};
  request.headers.forEach((value, key) => {
    headersObj[key.toLowerCase()] = value;
  });

  const queryObj: Record<string, string | string[] | undefined> = {};
  url.searchParams.forEach((value, key) => {
    const existing = queryObj[key];
    if (existing === undefined) {
      queryObj[key] = value;
    } else if (Array.isArray(existing)) {
      existing.push(value);
    } else {
      queryObj[key] = [existing, value];
    }
  });

  const rawForwarded = headersObj['x-forwarded-for']?.split(',')[0]?.trim();
  const hostVal = (headersObj['x-forwarded-host'] || headersObj['host'] || '').toLowerCase();
  const hostOnly = hostVal.startsWith('[')
    ? hostVal.slice(1, hostVal.indexOf(']'))
    : hostVal.split(':')[0];
  const isLocalHost = hostOnly === 'localhost' || hostOnly === '127.0.0.1' || hostOnly === '::1';
  const remoteAddress = rawForwarded || (isLocalHost ? '127.0.0.1' : '');

  const mounts = getMounts();
  const req: MiniRequest = {
    method,
    path: pathname,
    params: {},
    query: queryObj,
    body: parsedBody,
    headers: headersObj,
    socket: { remoteAddress },
    get(name: string): string | undefined {
      const lower = name.toLowerCase();
      if (lower === 'host') {
        const xfHost = headersObj['x-forwarded-host'];
        if (xfHost) return xfHost;
      }
      return headersObj[lower];
    },
  };

  const isHttps =
    url.protocol === 'https:' ||
    headersObj['x-forwarded-proto']?.split(',')[0]?.trim().toLowerCase() === 'https' ||
    Boolean(headersObj['origin']?.startsWith('https://'));
  const res = createMiniResponse(isHttps);

  try {
    const guardsPassed = await runHandlerChain(
      [csrfOriginGuard, cachedAuthMiddleware!],
      req,
      res
    );
    if (res.sent) {
      return buildResponse(res);
    }
    if (!guardsPassed) {
      return NextResponse.json({ error: 'دسترسی غیرمجاز' }, { status: 403 });
    }

    for (const mount of mounts) {
      if (!matchesPrefix(pathname, mount.prefix)) continue;
      req.path = pathname.slice(mount.prefix.length) || '/';
      req.params = {};
      const handled = await mount.router.dispatch(req, res);
      if (handled || res.sent) {
        return buildResponse(res);
      }
    }

    return NextResponse.json({ error: 'مسیر یافت نشد' }, { status: 404 });
  } catch (err) {
    console.error('Unhandled API error:', err);
    return NextResponse.json({ error: 'خطای داخلی سرور' }, { status: 500 });
  }
}
