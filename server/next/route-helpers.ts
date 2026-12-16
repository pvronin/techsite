import { NextResponse } from 'next/server';
import { ENV } from '../config/env';
import { getServerContext } from '../db/bootstrap';
import { verifySessionToken } from '../utils/crypto';
import { parseCookies } from '../middleware/auth.middleware';
import { toPublicUser } from '../repositories/user.repository';
import { invalidateStoreCache } from '../utils/cache';
import { revalidateStorefrontCache } from '../utils/revalidate';
import type { UserProfile, UserRole } from '../../src/shared/types';
import { getClientIpFromHeaders, isTrustedProxyActive } from '../middleware/rate-limit.middleware';

export interface ServiceJsonResult<T = Record<string, unknown>> {
  status: number;
  body: T;
  headers?: Record<string, string>;
  sessionToken?: string;
}

export function isHttpsRequest(request: Request): boolean {
  try {
    const url = new URL(request.url);
    if (url.protocol === 'https:') return true;
  } catch {
    // ignore
  }
  const xfProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  if (xfProto === 'https') return true;
  const origin = request.headers.get('origin');
  return Boolean(origin?.startsWith('https://'));
}

function parseHostname(rawHost: string): string {
  const hostVal = rawHost.split(',')[0].trim().toLowerCase();
  return hostVal.startsWith('[') ? hostVal.slice(1, hostVal.indexOf(']')) : hostVal.split(':')[0];
}

function getEffectiveHostname(request: Request): string {
  const directHostRaw = request.headers.get('host') || '';
  const directHostname = parseHostname(directHostRaw);
  const directIsLocal =
    directHostname === 'localhost' || directHostname === '127.0.0.1' || directHostname === '::1';
  const forwardedHostRaw = request.headers.get('x-forwarded-host') || '';
  const forwardedHostname = parseHostname(forwardedHostRaw);

  if (isTrustedProxyActive(directIsLocal ? '127.0.0.1' : '') && forwardedHostname) {
    return forwardedHostname;
  }
  return directHostname || forwardedHostname;
}

export function getNextClientIp(request: Request): string {
  const hostOnly = getEffectiveHostname(request);
  const isLocalHost = hostOnly === 'localhost' || hostOnly === '127.0.0.1' || hostOnly === '::1';
  return getClientIpFromHeaders(request.headers, isLocalHost ? '127.0.0.1' : '');
}

export function isLocalNextBootstrapRequest(request: Request): boolean {
  const ip = getNextClientIp(request);
  const remoteIsLoopback =
    ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1' || ip.startsWith('::ffff:127.');
  if (!remoteIsLoopback) return false;

  const hostname = getEffectiveHostname(request);
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
}

export function verifyNextCsrfOrigin(request: Request): NextResponse | null {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return null;
  }

  const requestedWith = request.headers.get('x-requested-with');
  if (requestedWith === 'XMLHttpRequest') {
    return null;
  }

  const origin = request.headers.get('origin');
  const rawHost = request.headers.get('x-forwarded-host') || request.headers.get('host');
  const host = rawHost?.split(',')[0]?.trim().toLowerCase();

  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (host && originHost === host) {
        return null;
      }
    } catch {
      return NextResponse.json({ error: 'درخواست نامعتبر است' }, { status: 403 });
    }
    return NextResponse.json(
      { error: 'درخواست متقابل غیرمجاز مسدود شد (CSRF Check Failed)' },
      { status: 403 }
    );
  }

  return NextResponse.json(
    { error: 'هدر امنیتی درخواست نامعتبر است (CSRF Header Missing)' },
    { status: 403 }
  );
}

export async function parseJsonBodyWithLimit(
  request: Request,
  maxBytes = 1024 * 1024
): Promise<{ data: unknown } | { errorResponse: NextResponse }> {
  const declaredLen = request.headers.get('content-length');
  if (declaredLen !== null) {
    const parsedLen = Number(declaredLen);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      return {
        errorResponse: NextResponse.json(
          { error: 'حجم درخواست بیش از حد مجاز است' },
          { status: 413 }
        ),
      };
    }
  }

  if (!request.body) {
    return { data: {} };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => {});
          return {
            errorResponse: NextResponse.json(
              { error: 'حجم درخواست بیش از حد مجاز است' },
              { status: 413 }
            ),
          };
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  if (totalBytes === 0) {
    return { data: {} };
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const rawText = new TextDecoder('utf-8').decode(merged);
  if (!rawText.trim()) {
    return { data: {} };
  }

  try {
    return { data: JSON.parse(rawText) };
  } catch {
    return {
      errorResponse: NextResponse.json({ error: 'بدنه JSON درخواست نامعتبر است' }, { status: 400 }),
    };
  }
}

export function resolveSessionUserFromRequest(request: Request): UserProfile | null {
  const cookies = parseCookies(request.headers.get('cookie') || undefined);
  const cookieToken = cookies[ENV.SESSION_COOKIE_NAME];
  const authHeader = request.headers.get('authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;

  const token = cookieToken || bearerToken;
  if (!token) return null;

  const payload = verifySessionToken(token);
  if (!payload) return null;

  const { userRepo } = getServerContext();
  const userRecord = userRepo.findById(payload.sub);
  if (!userRecord || !userRecord.isActive) return null;
  return toPublicUser(userRecord);
}

export function requireAuthUser(
  request: Request
): { user: UserProfile } | { errorResponse: NextResponse } {
  const user = resolveSessionUserFromRequest(request);
  if (!user) {
    return {
      errorResponse: NextResponse.json(
        { error: 'برای انجام این عملیات باید وارد حساب کاربری خود شوید' },
        { status: 401 }
      ),
    };
  }
  return { user };
}

export function requireRolesUser(
  request: Request,
  allowedRoles: UserRole[]
): { user: UserProfile } | { errorResponse: NextResponse } {
  const user = resolveSessionUserFromRequest(request);
  if (!user) {
    return {
      errorResponse: NextResponse.json({ error: 'احراز هویت الزامی است' }, { status: 401 }),
    };
  }
  if (!allowedRoles.includes(user.role)) {
    return {
      errorResponse: NextResponse.json(
        { error: 'شما مجوز دسترسی به این بخش را ندارید' },
        { status: 403 }
      ),
    };
  }
  return { user };
}

export async function parseAuthenticatedMutation(
  request: Request,
  options: { roles?: UserRole[]; maxBytes?: number; allowEmptyBody?: boolean } = {}
): Promise<{ user: UserProfile; body: unknown } | { errorResponse: NextResponse }> {
  const csrfError = verifyNextCsrfOrigin(request);
  if (csrfError) return { errorResponse: csrfError };

  const auth = options.roles ? requireRolesUser(request, options.roles) : requireAuthUser(request);
  if ('errorResponse' in auth) return auth;

  if (options.allowEmptyBody && !request.body) {
    return { user: auth.user, body: {} };
  }

  const parsed = await parseJsonBodyWithLimit(request, options.maxBytes ?? 1024 * 1024);
  if ('errorResponse' in parsed) return parsed;
  return { user: auth.user, body: parsed.data };
}

export function jsonFromServiceResult<T>(
  result: ServiceJsonResult<T>,
  options: { invalidateCacheOnSuccess?: boolean; request?: Request } = {}
): NextResponse {
  if (options.invalidateCacheOnSuccess && result.status < 400) {
    invalidateStoreCache();
    revalidateStorefrontCache();
  }
  const response = NextResponse.json(result.body, { status: result.status });
  if (result.headers) {
    for (const [k, v] of Object.entries(result.headers)) {
      response.headers.set(k, v);
    }
  }
  if (result.sessionToken && options.request) {
    attachSessionCookie(response, result.sessionToken, options.request);
  }
  return response;
}

export function invalidateAllStorefrontCaches(): void {
  invalidateStoreCache();
  revalidateStorefrontCache();
}

export function attachSessionCookie(response: NextResponse, token: string, request: Request): void {
  const secure = isHttpsRequest(request);
  const maxAge = Math.floor(ENV.SESSION_TTL_MS / 1000);
  const parts = [
    `${ENV.SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAge}`,
  ];
  if (secure) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  response.headers.append('Set-Cookie', parts.join('; '));
}

export function clearNextSessionCookie(response: NextResponse, request: Request): void {
  const secure = isHttpsRequest(request);
  const parts = [`${ENV.SESSION_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (secure) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  response.headers.append('Set-Cookie', parts.join('; '));
}
