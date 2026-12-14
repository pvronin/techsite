import { NextResponse } from 'next/server';
import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
} from '../../../../../../server/next/route-helpers';
import { bulkAdjustAdminProductPrices } from '../../../../../../server/services/admin-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const parsed = await parseAuthenticatedMutation(request, { roles: ['admin'] });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  return jsonFromServiceResult(
    bulkAdjustAdminProductPrices({ actor: parsed.user, body: parsed.body }),
    { invalidateCacheOnSuccess: true }
  );
}
