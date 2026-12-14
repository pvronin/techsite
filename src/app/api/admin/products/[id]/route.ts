import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
  requireRolesUser,
  verifyNextCsrfOrigin,
} from '../../../../../../server/next/route-helpers';
import {
  deleteAdminProduct,
  updateAdminProduct,
} from '../../../../../../server/services/admin-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const parsed = await parseAuthenticatedMutation(request, { roles: ['admin'] });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const { id } = await context.params;
  return jsonFromServiceResult(
    updateAdminProduct({ actor: parsed.user, productId: Number(id), body: parsed.body }),
    { invalidateCacheOnSuccess: true }
  );
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrfError = verifyNextCsrfOrigin(request);
  if (csrfError) return csrfError;

  const auth = requireRolesUser(request, ['admin']);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await context.params;
  return jsonFromServiceResult(deleteAdminProduct({ actor: auth.user, productId: Number(id) }), {
    invalidateCacheOnSuccess: true,
  });
}
