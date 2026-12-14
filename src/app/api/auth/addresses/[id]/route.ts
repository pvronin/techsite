import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
  verifyNextCsrfOrigin,
  requireAuthUser,
} from '../../../../../../server/next/route-helpers';
import {
  deleteUserAddress,
  updateUserAddress,
} from '../../../../../../server/services/auth-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const parsed = await parseAuthenticatedMutation(request);
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const { id } = await context.params;
  return jsonFromServiceResult(
    updateUserAddress({
      userId: parsed.user.id,
      addressId: Number(id),
      body: parsed.body,
    })
  );
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrfError = verifyNextCsrfOrigin(request);
  if (csrfError) return csrfError;

  const auth = requireAuthUser(request);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await context.params;
  return jsonFromServiceResult(
    deleteUserAddress({
      userId: auth.user.id,
      addressId: Number(id),
    })
  );
}
