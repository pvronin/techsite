import crypto from 'node:crypto';
import path from 'node:path';

const globalForEnv = globalThis as typeof globalThis & {
  __avatechSessionSecret?: string;
  __avatechSessionWarned?: boolean;
};

function resolveSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) return configured;

  if (!globalForEnv.__avatechSessionSecret) {
    globalForEnv.__avatechSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  if (process.env.NODE_ENV === 'production' && !globalForEnv.__avatechSessionWarned) {
    globalForEnv.__avatechSessionWarned = true;
    console.warn(
      '[AvaTech] WARNING: SESSION_SECRET is not set in production; using an ephemeral process secret.'
    );
  }
  return globalForEnv.__avatechSessionSecret;
}

export const ENV = {
  PORT: Number(process.env.PORT || 3000),
  NODE_ENV: process.env.NODE_ENV || 'development',
  APP_URL:
    process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL.replace(/\/+$/, '')
      : '',
  SESSION_SECRET: resolveSessionSecret(),
  SQLITE_DB_PATH: path.resolve(
    /*turbopackIgnore: true*/ process.cwd(),
    process.env.SQLITE_DB_PATH || 'data/store.sqlite'
  ),
  SESSION_COOKIE_NAME: 'avatech_session',
  SESSION_TTL_MS: 7 * 24 * 60 * 60 * 1000,
};
