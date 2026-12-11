import type { NextFunction, Request, Response } from 'express';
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
  const secureAttribute = ENV.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${ENV.SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; SameSite=Lax${secureAttribute}`
  );
}

export function clearSessionCookie(res: Response): void {
  const secureAttribute = ENV.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${ENV.SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secureAttribute}`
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

  const originOrReferer = req.headers.origin || req.headers.referer;
  const requestHost = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (originOrReferer && requestHost) {
    try {
      const sourceHost = new URL(originOrReferer).host.toLowerCase();
      const expectedHost = requestHost.split(',')[0].trim().toLowerCase();
      if (sourceHost === expectedHost) {
        next();
        return;
      }
    } catch {
      // Invalid or relative Origin/Referer is rejected below.
    }
  }

  res.status(403).json({ error: 'درخواست نامعتبر است (بررسی امنیتی Origin)' });
}
