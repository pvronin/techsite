import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
  verifyNextCsrfOrigin,
  requireRolesUser,
} from '../../../../../../server/next/route-helpers';
import {
  deleteAdminSupplier,
  updateAdminSupplier,
} from '../../../../../../server/services/suppliers-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const parsed = await parseAuthenticatedMutation(request, { roles: ['admin'] });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const { id } = await context.params;
  return jsonFromServiceResult(
    await updateAdminSupplier({
      actor: parsed.user,
      supplierId: Number(id),
      body: parsed.body,
    })
  );
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrfError = verifyNextCsrfOrigin(request);
  if (csrfError) return csrfError;

  const auth = requireRolesUser(request, ['admin']);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await context.params;
  return jsonFromServiceResult(
    deleteAdminSupplier({
      actor: auth.user,
      supplierId: Number(id),
    })
  );
}
