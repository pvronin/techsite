import { NextResponse } from 'next/server';
import {
  parseJsonBodyWithLimit,
  verifyNextCsrfOrigin,
} from '../../../../../server/next/route-helpers';
import { getProductsByIdsPayload } from '../../../../../server/services/products-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const csrfError = verifyNextCsrfOrigin(request);
  if (csrfError) return csrfError;

  const parsed = await parseJsonBodyWithLimit(request, 64 * 1024);
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const result = getProductsByIdsPayload(parsed.data);
  return NextResponse.json(result.body, { status: result.status });
}
