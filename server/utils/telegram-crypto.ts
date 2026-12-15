import crypto from 'node:crypto';
import { ENV } from '../config/env';

function getCipherKey(): Buffer {
  return crypto.createHash('sha256').update(`avatech-tg:${ENV.SESSION_SECRET}`).digest();
}

export function encryptTelegramSecret(plainText: string): string {
  const clean = plainText.trim();
  if (!clean) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getCipherKey(), iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptTelegramSecret(stored: string): string {
  const raw = stored.trim();
  if (!raw) return '';
  const parts = raw.split('.');
  if (parts.length !== 3) return '';
  try {
    const [ivB64, tagB64, dataB64] = parts;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getCipherKey(),
      Buffer.from(ivB64, 'base64url')
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64url')),
      decipher.final(),
    ]);
    return plain.toString('utf8');
  } catch {
    return '';
  }
}

export function maskTelegramSecret(secret: string): string {
  const clean = secret.trim();
  if (!clean) return '';
  if (clean.length <= 8) return '••••••••';
  const colonIdx = clean.indexOf(':');
  if (colonIdx > 0 && colonIdx < 16) {
    return `${clean.slice(0, colonIdx + 4)}••••${clean.slice(-4)}`;
  }
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}

export function timingSafeTokenEqual(expected: string, supplied: string): boolean {
  if (!expected || !supplied) return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(supplied, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
