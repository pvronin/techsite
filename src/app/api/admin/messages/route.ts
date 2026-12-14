import { NextResponse } from 'next/server';
import { requireRolesUser } from '../../../../../server/next/route-helpers';
import { listAdminContactMessages } from '../../../../../server/services/admin-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = requireRolesUser(request, ['admin']);
  if ('errorResponse' in auth) return auth.errorResponse;

  return NextResponse.json(listAdminContactMessages());
}
