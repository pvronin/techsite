import { NextResponse } from 'next/server';
import { requireRolesUser } from '../../../../../server/next/route-helpers';
import { listAdminSupportTickets } from '../../../../../server/services/admin-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = requireRolesUser(request, ['admin']);
  if ('errorResponse' in auth) return auth.errorResponse;

  const url = new URL(request.url);
  return NextResponse.json(listAdminSupportTickets(url.searchParams));
}
