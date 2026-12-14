import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getServerContext } from '../../../../../server/db/bootstrap';
import { initializeSupplierSchema } from '../../../../../server/db/supplier-schema';
import { invalidateAllStorefrontCaches } from '../../../../../server/next/route-helpers';
import { runDueSupplierSyncs } from '../../../../../server/services/supplier-sync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function hasValidCronSecret(request: Request): boolean {
  const expected =
    process.env.CRON_SECRET?.trim() || process.env.SUPPLIER_SYNC_SECRET?.trim() || '';
  if (expected.length < 32) return false;

  const authorization = request.headers.get('authorization') || '';
  const supplied = authorization.startsWith('Bearer ')
    ? authorization.slice(7).trim()
    : request.headers.get('x-cron-secret') || '';

  if (!supplied) return false;
  const expectedBuffer = Buffer.from(expected, 'utf8');
  const suppliedBuffer = Buffer.from(supplied, 'utf8');

  return (
    expectedBuffer.length === suppliedBuffer.length &&
    crypto.timingSafeEqual(expectedBuffer, suppliedBuffer)
  );
}

export async function GET(request: Request) {
  const configuredSecret =
    process.env.CRON_SECRET?.trim() || process.env.SUPPLIER_SYNC_SECRET?.trim() || '';
  if (configuredSecret.length < 32) {
    return NextResponse.json(
      {
        error:
          'برای فعال‌سازی زمان‌بندی، CRON_SECRET یا SUPPLIER_SYNC_SECRET با حداقل ۳۲ کاراکتر تنظیم کنید.',
      },
      { status: 503 }
    );
  }

  if (!hasValidCronSecret(request)) {
    return NextResponse.json({ error: 'دسترسی غیرمجاز' }, { status: 401 });
  }

  try {
    const context = getServerContext();
    initializeSupplierSchema(context.db);
    const results = await runDueSupplierSyncs(
      context.db,
      context.productRepo,
      context.taxonomyRepo
    );
    if (results.some((item) => item.success && (item.result?.updatedCount ?? 0) > 0)) {
      invalidateAllStorefrontCaches();
    }

    return NextResponse.json({
      success: true,
      checkedAt: new Date().toISOString(),
      processed: results.length,
      succeeded: results.filter((item) => item.success).length,
      failed: results.filter((item) => !item.success).length,
      results,
    });
  } catch (error) {
    console.error('[supplier-sync-cron] failed:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'اجرای همگام‌سازی زمان‌بندی‌شده ناموفق بود.',
      },
      { status: 500 }
    );
  }
}
