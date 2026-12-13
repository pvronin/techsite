import { headers } from 'next/headers';
import { ENV } from '../config/env';

export async function getRequestOrigin(): Promise<string> {
  if (ENV.APP_URL) return ENV.APP_URL;
  const hdrs = await headers();
  const host = hdrs.get('x-forwarded-host') || hdrs.get('host');
  const proto = hdrs.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'http';
  return host ? `${proto}://${host}` : 'http://localhost:3000';
}
