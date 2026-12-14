import crypto from 'node:crypto';
import path from 'node:path';

const globalForEnv = globalThis as typeof globalThis & {
  __avatechSessionSecret?: string;
};

const PLACEHOLDER_SECRETS = new Set([
  '',
  'replace-with-a-long-random-secret',
  'changeme',
  'secret',
]);

export function isProductionRuntime(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === 'production' && env.NEXT_PHASE !== 'phase-production-build';
}

export function resolveAppUrl(env: NodeJS.ProcessEnv = process.env): string {
  const raw = env.APP_URL?.trim() || '';
  const valid =
    raw && raw !== 'MY_APP_URL' && /^https?:\/\//i.test(raw) ? raw.replace(/\/+$/, '') : '';
  if (valid) return valid;
  if (isProductionRuntime(env)) {
    throw new Error(
      '[AvaTech] APP_URL must be configured to a valid http(s) URL when running in production.'
    );
  }
  return '';
}

export function resolveSessionSecret(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.SESSION_SECRET?.trim() || '';
  if (configured.length >= 32 && !PLACEHOLDER_SECRETS.has(configured.toLowerCase())) {
    return configured;
  }
  if (isProductionRuntime(env)) {
    throw new Error(
      '[AvaTech] SESSION_SECRET must be set to a strong random secret (at least 32 characters) when running in production.'
    );
  }
  if (!globalForEnv.__avatechSessionSecret) {
    globalForEnv.__avatechSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalForEnv.__avatechSessionSecret;
}

export function getPublicOrigin(env: NodeJS.ProcessEnv = process.env): string {
  return resolveAppUrl(env) || 'http://localhost:3000';
}

export const ENV = {
  PORT: Number(process.env.PORT || 3000),
  NODE_ENV: process.env.NODE_ENV || 'development',
  APP_URL: resolveAppUrl(),
  SESSION_SECRET: resolveSessionSecret(),
  get SQLITE_DB_PATH(): string {
    return path.resolve(
      /*turbopackIgnore: true*/ process.cwd(),
      process.env.SQLITE_DB_PATH || 'data/store.sqlite'
    );
  },
  SESSION_COOKIE_NAME: 'avatech_session',
  SESSION_TTL_MS: 7 * 24 * 60 * 60 * 1000,
};
