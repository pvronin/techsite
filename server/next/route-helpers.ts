import { NextResponse } from 'next/server';
import { ENV } from '../config/env';
import { getServerContext } from '../db/bootstrap';
import { verifySessionToken } from '../utils/crypto';
import { parseCookies } from '../middleware/auth.middleware';
import { toPublicUser } from '../repositories/user.repository';
import type { UserProfile } from '../../src/shared/types';
import { getClientIpFromHeaders } from '../middleware/rate-limit.middleware';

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

export function getNextClientIp(request: Request): string {
  const hostVal = (
    request.headers.get('x-forwarded-host') ||
    request.headers.get('host') ||
    ''
  )
    .split(',')[0]
    .trim()
    .toLowerCase();
  const hostOnly = hostVal.startsWith('[')
    ? hostVal.slice(1, hostVal.indexOf(']'))
    : hostVal.split(':')[0];
  const isLocalHost = hostOnly === 'localhost' || hostOnly === '127.0.0.1' || hostOnly === '::1';
  return getClientIpFromHeaders(request.headers, isLocalHost ? '127.0.0.1' : '');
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
      errorResponse: NextResponse.json(
        { error: 'بدنه JSON درخواست نامعتبر است' },
        { status: 400 }
      ),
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

export function attachSessionCookie(
  response: NextResponse,
  token: string,
  request: Request
): void {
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
  const parts = [
    `${ENV.SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (secure) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  response.headers.append('Set-Cookie', parts.join('; '));
}
