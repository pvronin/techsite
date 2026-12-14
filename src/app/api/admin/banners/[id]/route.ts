import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
  requireRolesUser,
  verifyNextCsrfOrigin,
} from '../../../../../../server/next/route-helpers';
import {
  deleteAdminBanner,
  updateAdminBanner,
} from '../../../../../../server/services/admin-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const parsed = await parseAuthenticatedMutation(request, { roles: ['admin'] });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const { id } = await context.params;
  return jsonFromServiceResult(
    updateAdminBanner({
      actor: parsed.user,
      bannerId: Number(id),
      body: parsed.body,
    }),
    { invalidateCacheOnSuccess: true }
  );
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrfError = verifyNextCsrfOrigin(request);
  if (csrfError) return csrfError;

  const auth = requireRolesUser(request, ['admin']);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await context.params;
  return jsonFromServiceResult(deleteAdminBanner({ actor: auth.user, bannerId: Number(id) }), {
    invalidateCacheOnSuccess: true,
  });
}
