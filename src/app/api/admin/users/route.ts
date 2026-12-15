import { NextResponse } from 'next/server';
import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
  requireRolesUser,
} from '../../../../../server/next/route-helpers';
import { createAdminUser, listAdminUsers } from '../../../../../server/services/admin-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = requireRolesUser(request, ['admin']);
  if ('errorResponse' in auth) return auth.errorResponse;

  const url = new URL(request.url);
  return NextResponse.json(listAdminUsers(url.searchParams));
}

export async function POST(request: Request) {
  const parsed = await parseAuthenticatedMutation(request, { roles: ['admin'] });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const result = await createAdminUser({ actor: parsed.user, body: parsed.body });
  return jsonFromServiceResult(result, { invalidateCacheOnSuccess: true });
}
