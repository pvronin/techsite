import type { NextFunction, Request, Response } from '../next/mini-router';
import { ENV } from '../config/env';
import { verifySessionToken } from '../utils/crypto';
import { SqliteUserRepository, toPublicUser } from '../repositories/user.repository';
import type { UserProfile, UserRole } from '../../src/shared/types';

export interface AuthenticatedRequest extends Request {
  user?: UserProfile;
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx <= 0) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

export function setSessionCookie(res: Response, token: string): void {
  const maxAgeSeconds = Math.floor(ENV.SESSION_TTL_MS / 1000);
  const attrs =
    res.isSecure !== false
      ? 'HttpOnly; Secure; SameSite=None; Partitioned'
      : 'HttpOnly; SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `${ENV.SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSeconds}; ${attrs}`
  );
}

export function clearSessionCookie(res: Response): void {
  const attrs =
    res.isSecure !== false
      ? 'HttpOnly; Secure; SameSite=None; Partitioned'
      : 'HttpOnly; SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `${ENV.SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; ${attrs}`
  );
}

export function createAuthMiddleware(userRepo: SqliteUserRepository) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    const cookies = parseCookies(req.headers.cookie);
    let token = cookies[ENV.SESSION_COOKIE_NAME];

    if (!token && req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.slice(7).trim();
    }

    if (token) {
      const payload = verifySessionToken(token);
      if (payload) {
        const user = userRepo.findById(payload.sub);
        if (user && user.isActive) {
          req.user = toPublicUser(user);
        }
      }
    }

    next();
  };
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'برای انجام این عملیات باید وارد حساب کاربری خود شوید' });
    return;
  }
  next();
}

export function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'احراز هویت الزامی است' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: 'شما مجوز دسترسی به این بخش را ندارید' });
      return;
    }
    next();
  };
}

export function csrfOriginGuard(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }

  const requestedWith = req.headers['x-requested-with'];
  if (requestedWith === 'XMLHttpRequest') {
    next();
    return;
  }

  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host.split(',')[0].trim()) {
        next();
        return;
      }
    } catch {
      // fall through
    }
  }

  res.status(403).json({ error: 'درخواست نامعتبر است (بررسی امنیتی Origin)' });
}
