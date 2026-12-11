import { getEffectivePrice } from './catalog';
import { toAsciiDigits } from './validators';
import type { Product } from './types';

export type CompareWinner = 'left' | 'right' | 'tie' | 'none';

export type CompareRowKey =
  | 'price'
  | 'rating'
  | 'stock'
  | 'processor'
  | 'ram'
  | 'storage'
  | 'display'
  | 'gpu'
  | 'battery'
  | 'camera'
  | 'warranty';

export interface CompareComparisonResult {
  winners: Record<CompareRowKey, CompareWinner>;
  leftAdvantages: number;
  rightAdvantages: number;
}

export function parseCapacityGb(raw?: string): number | null {
  if (!raw) return null;
  const ascii = toAsciiDigits(raw).toUpperCase();
  const tbMatch = /(\d+(?:\.\d+)?)\s*(?:TB|ترابایت)/i.exec(ascii);
  if (tbMatch) {
    return Number(tbMatch[1]) * 1024;
  }
  const gbMatch = /(\d+(?:\.\d+)?)\s*(?:GB|گیگابایت)/i.exec(ascii);
  if (gbMatch) {
    return Number(gbMatch[1]);
  }
  return null;
}

export function parseBatteryComparable(raw?: string): { value: number; unit: 'mah' | 'wh' | 'hr' } | null {
  if (!raw) return null;
  const ascii = toAsciiDigits(raw).toUpperCase();
  const mah = /(\d+(?:\.\d+)?)\s*MAH/i.exec(ascii);
  if (mah) return { value: Number(mah[1]), unit: 'mah' };
  const wh = /(\d+(?:\.\d+)?)\s*WH/i.exec(ascii);
  if (wh) return { value: Number(wh[1]), unit: 'wh' };
  const hr = /(\d+(?:\.\d+)?)\s*(?:ساعت|HR|HOUR)/i.exec(ascii);
  if (hr) return { value: Number(hr[1]), unit: 'hr' };
  return null;
}

export function parseRefreshHz(raw?: string): number | null {
  if (!raw) return null;
  const ascii = toAsciiDigits(raw).toUpperCase();
  const hz = /(\d+(?:\.\d+)?)\s*(?:HZ|هرتز)/i.exec(ascii);
  return hz ? Number(hz[1]) : null;
}

export function parseCameraMainMp(raw?: string): number | null {
  if (!raw) return null;
  const ascii = toAsciiDigits(raw).toUpperCase();
  const matches = [...ascii.matchAll(/(\d+(?:\.\d+)?)\s*MP/gi)];
  if (!matches.length) return null;
  return Math.max(...matches.map((m) => Number(m[1])));
}

export function parseWarrantyMonths(raw?: string): number | null {
  if (!raw) return null;
  const ascii = toAsciiDigits(raw);
  const yr = /(\d+(?:\.\d+)?)\s*(?:سال|YEAR)/i.exec(ascii);
  if (yr) return Number(yr[1]) * 12;
  const mo = /(\d+(?:\.\d+)?)\s*(?:ماه|MONTH)/i.exec(ascii);
  if (mo) return Number(mo[1]);
  return null;
}

function compareNumeric(
  a: number | null,
  b: number | null,
  higherWins: boolean
): CompareWinner {
  if (a === null || b === null || !Number.isFinite(a) || !Number.isFinite(b)) {
    return 'none';
  }
  if (Math.abs(a - b) < 1e-6) return 'tie';
  if (higherWins) {
    return a > b ? 'left' : 'right';
  }
  return a < b ? 'left' : 'right';
}

export function compareTwoProducts(left: Product, right: Product): CompareComparisonResult {
  const leftBat = parseBatteryComparable(left.specs.battery);
  const rightBat = parseBatteryComparable(right.specs.battery);
  const batWinner: CompareWinner =
    leftBat && rightBat && leftBat.unit === rightBat.unit
      ? compareNumeric(leftBat.value, rightBat.value, true)
      : 'none';

  const winners: Record<CompareRowKey, CompareWinner> = {
    price: compareNumeric(getEffectivePrice(left), getEffectivePrice(right), false),
    rating:
      left.reviewCount > 0 || right.reviewCount > 0
        ? compareNumeric(left.ratingAvg, right.ratingAvg, true)
        : 'none',
    stock: compareNumeric(left.stock, right.stock, true),
    processor: 'none',
    ram: compareNumeric(parseCapacityGb(left.specs.ram), parseCapacityGb(right.specs.ram), true),
    storage: compareNumeric(
      parseCapacityGb(left.specs.storage),
      parseCapacityGb(right.specs.storage),
      true
    ),
    display: compareNumeric(
      parseRefreshHz(left.specs.display),
      parseRefreshHz(right.specs.display),
      true
    ),
    gpu: 'none',
    battery: batWinner,
    camera: compareNumeric(
      parseCameraMainMp(left.specs.camera),
      parseCameraMainMp(right.specs.camera),
      true
    ),
    warranty: compareNumeric(
      parseWarrantyMonths(left.specs.warranty),
      parseWarrantyMonths(right.specs.warranty),
      true
    ),
  };

  let leftAdvantages = 0;
  let rightAdvantages = 0;
  for (const w of Object.values(winners)) {
    if (w === 'left') leftAdvantages += 1;
    if (w === 'right') rightAdvantages += 1;
  }

  return { winners, leftAdvantages, rightAdvantages };
}
