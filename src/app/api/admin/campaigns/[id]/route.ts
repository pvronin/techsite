import { NextResponse } from 'next/server';
import {
  invalidateAllStorefrontCaches,
  jsonFromServiceResult,
  parseAuthenticatedMutation,
  requireRolesUser,
  verifyNextCsrfOrigin,
} from '../../../../../../server/next/route-helpers';
import {
  deleteAdminCampaign,
  toggleAdminCampaign,
} from '../../../../../../server/services/admin-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const parsed = await parseAuthenticatedMutation(request, { roles: ['admin'] });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const { id } = await context.params;
  return jsonFromServiceResult(
    toggleAdminCampaign({
      actor: parsed.user,
      campaignId: Number(id),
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
  const result = deleteAdminCampaign({ actor: auth.user, campaignId: Number(id) });
  invalidateAllStorefrontCaches();
  return NextResponse.json(result);
}
