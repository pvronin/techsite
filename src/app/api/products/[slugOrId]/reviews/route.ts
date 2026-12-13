import { NextResponse } from 'next/server';
import { resolveSessionUserFromRequest } from '../../../../../../server/next/route-helpers';
import { getProductReviewsApiPayload } from '../../../../../../server/services/products-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: Promise<{ slugOrId: string }> }) {
  const { slugOrId } = await context.params;
  const user = resolveSessionUserFromRequest(request);
  const url = new URL(request.url);
  const result = getProductReviewsApiPayload(decodeURIComponent(slugOrId), url.searchParams, user);
  return NextResponse.json(result.body, { status: result.status });
}
