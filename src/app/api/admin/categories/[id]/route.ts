import { NextResponse } from 'next/server';
import {
  invalidateAllStorefrontCaches,
  parseAuthenticatedMutation,
  requireRolesUser,
  verifyNextCsrfOrigin,
} from '../../../../../../server/next/route-helpers';
import {
  deleteAdminCategory,
  toggleAdminCategory,
} from '../../../../../../server/services/admin-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const parsed = await parseAuthenticatedMutation(request, { roles: ['admin'] });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const { id } = await context.params;
  const result = toggleAdminCategory(Number(id), parsed.body);
  invalidateAllStorefrontCaches();
  return NextResponse.json(result);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrfError = verifyNextCsrfOrigin(request);
  if (csrfError) return csrfError;

  const auth = requireRolesUser(request, ['admin']);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await context.params;
  const result = deleteAdminCategory(Number(id));
  invalidateAllStorefrontCaches();
  return NextResponse.json(result);
}
