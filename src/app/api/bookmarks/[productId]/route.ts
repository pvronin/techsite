import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
  requireAuthUser,
  verifyNextCsrfOrigin,
} from '../../../../../server/next/route-helpers';
import {
  addUserBookmark,
  removeUserBookmark,
} from '../../../../../server/services/account-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request, context: { params: Promise<{ productId: string }> }) {
  const parsed = await parseAuthenticatedMutation(request, { allowEmptyBody: true });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const { productId } = await context.params;
  return jsonFromServiceResult(
    addUserBookmark({ userId: parsed.user.id, productId: Number(productId) })
  );
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ productId: string }> }
) {
  const csrfError = verifyNextCsrfOrigin(request);
  if (csrfError) return csrfError;

  const auth = requireAuthUser(request);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { productId } = await context.params;
  return jsonFromServiceResult(
    removeUserBookmark({ userId: auth.user.id, productId: Number(productId) })
  );
}
