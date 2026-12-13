import { NextResponse } from 'next/server';
import { resolveSessionUserFromRequest } from '../../../../../server/next/route-helpers';
import { getProductDetailApiPayload } from '../../../../../server/services/products-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ slugOrId: string }> }
) {
  const { slugOrId } = await context.params;
  const user = resolveSessionUserFromRequest(request);
  const result = getProductDetailApiPayload(decodeURIComponent(slugOrId), user);
  return NextResponse.json(result.body, { status: result.status });
}
