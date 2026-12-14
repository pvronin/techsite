import { NextResponse } from 'next/server';
import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
  requireRolesUser,
} from '../../../../../server/next/route-helpers';
import { createAdminBanner, listAdminBanners } from '../../../../../server/services/admin-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = requireRolesUser(request, ['admin']);
  if ('errorResponse' in auth) return auth.errorResponse;

  return NextResponse.json(listAdminBanners());
}

export async function POST(request: Request) {
  const parsed = await parseAuthenticatedMutation(request, { roles: ['admin'] });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  return jsonFromServiceResult(createAdminBanner({ actor: parsed.user, body: parsed.body }), {
    invalidateCacheOnSuccess: true,
  });
}
