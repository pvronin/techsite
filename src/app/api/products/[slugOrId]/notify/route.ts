import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
  requireAuthUser,
  verifyNextCsrfOrigin,
} from '../../../../../../server/next/route-helpers';
import {
  subscribeProductStockAlert,
  unsubscribeProductStockAlert,
} from '../../../../../../server/services/account-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request, context: { params: Promise<{ slugOrId: string }> }) {
  const parsed = await parseAuthenticatedMutation(request, { allowEmptyBody: true });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const { slugOrId } = await context.params;
  return jsonFromServiceResult(
    subscribeProductStockAlert({ userId: parsed.user.id, productId: Number(slugOrId) })
  );
}

export async function DELETE(request: Request, context: { params: Promise<{ slugOrId: string }> }) {
  const csrfError = verifyNextCsrfOrigin(request);
  if (csrfError) return csrfError;

  const auth = requireAuthUser(request);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { slugOrId } = await context.params;
  return jsonFromServiceResult(
    unsubscribeProductStockAlert({ userId: auth.user.id, productId: Number(slugOrId) })
  );
}
