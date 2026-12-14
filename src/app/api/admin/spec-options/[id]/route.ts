import { NextResponse } from 'next/server';
import {
  invalidateAllStorefrontCaches,
  requireRolesUser,
  verifyNextCsrfOrigin,
} from '../../../../../../server/next/route-helpers';
import { deleteAdminSpecOption } from '../../../../../../server/services/admin-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrfError = verifyNextCsrfOrigin(request);
  if (csrfError) return csrfError;

  const auth = requireRolesUser(request, ['admin']);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await context.params;
  const result = deleteAdminSpecOption(Number(id));
  invalidateAllStorefrontCaches();
  return NextResponse.json(result);
}
