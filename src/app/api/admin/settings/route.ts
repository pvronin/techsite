import { NextResponse } from 'next/server';
import {
  invalidateAllStorefrontCaches,
  parseAuthenticatedMutation,
  requireRolesUser,
} from '../../../../../server/next/route-helpers';
import {
  getAdminSettings,
  updateAdminSettings,
} from '../../../../../server/services/admin-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = requireRolesUser(request, ['admin']);
  if ('errorResponse' in auth) return auth.errorResponse;

  return NextResponse.json(getAdminSettings());
}

export async function PUT(request: Request) {
  const parsed = await parseAuthenticatedMutation(request, { roles: ['admin'] });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const result = updateAdminSettings({ actor: parsed.user, body: parsed.body });
  invalidateAllStorefrontCaches();
  return NextResponse.json(result);
}
