import { NextResponse } from 'next/server';
import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
  requireAuthUser,
  resolveSessionUserFromRequest,
  verifyNextCsrfOrigin,
} from '../../../../../../server/next/route-helpers';
import { getProductReviewsApiPayload } from '../../../../../../server/services/products-service';
import {
  createProductReview,
  deleteProductReview,
  updateProductReview,
} from '../../../../../../server/services/account-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: Promise<{ slugOrId: string }> }) {
  const { slugOrId } = await context.params;
  const user = resolveSessionUserFromRequest(request);
  const url = new URL(request.url);
  const result = getProductReviewsApiPayload(decodeURIComponent(slugOrId), url.searchParams, user);
  return NextResponse.json(result.body, { status: result.status });
}

export async function POST(request: Request, context: { params: Promise<{ slugOrId: string }> }) {
  const parsed = await parseAuthenticatedMutation(request);
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const { slugOrId } = await context.params;
  return jsonFromServiceResult(
    createProductReview({
      userId: parsed.user.id,
      productId: Number(slugOrId),
      body: parsed.body,
    }),
    { invalidateCacheOnSuccess: true }
  );
}

export async function PUT(request: Request, context: { params: Promise<{ slugOrId: string }> }) {
  const parsed = await parseAuthenticatedMutation(request);
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const { slugOrId } = await context.params;
  return jsonFromServiceResult(
    updateProductReview({
      userId: parsed.user.id,
      productId: Number(slugOrId),
      body: parsed.body,
    }),
    { invalidateCacheOnSuccess: true }
  );
}

export async function DELETE(request: Request, context: { params: Promise<{ slugOrId: string }> }) {
  const csrfError = verifyNextCsrfOrigin(request);
  if (csrfError) return csrfError;

  const auth = requireAuthUser(request);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { slugOrId } = await context.params;
  return jsonFromServiceResult(
    deleteProductReview({
      userId: auth.user.id,
      productId: Number(slugOrId),
    }),
    { invalidateCacheOnSuccess: true }
  );
}
