import { NextResponse } from 'next/server';
import { requireAuthUser } from '../../../../../server/next/route-helpers';
import { listUserSupportTickets } from '../../../../../server/services/account-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = requireAuthUser(request);
  if ('errorResponse' in auth) return auth.errorResponse;

  return NextResponse.json(listUserSupportTickets(auth.user.id));
}
