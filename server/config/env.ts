import crypto from 'node:crypto';
import path from 'node:path';

const NODE_ENV = process.env.NODE_ENV || 'development';
const configuredSessionSecret = process.env.SESSION_SECRET?.trim();
const ephemeralSessionSecret = crypto.randomBytes(32).toString('hex');

if (
  NODE_ENV === 'production' &&
  (!configuredSessionSecret || configuredSessionSecret === 'replace-with-a-long-random-secret')
) {
  throw new Error('SESSION_SECRET must be configured with a strong, persistent value in production.');
}

export const ENV = {
  PORT: Number(process.env.PORT || 3000),
  NODE_ENV,
  APP_URL:
    process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL.replace(/\/+$/, '')
      : '',
  SESSION_SECRET:
    configuredSessionSecret && configuredSessionSecret !== 'replace-with-a-long-random-secret'
      ? configuredSessionSecret
      : ephemeralSessionSecret,
  SQLITE_DB_PATH: path.resolve(process.cwd(), process.env.SQLITE_DB_PATH || 'data/store.sqlite'),
  SESSION_COOKIE_NAME: 'avatech_session',
  SESSION_TTL_MS: 7 * 24 * 60 * 60 * 1000,
};
