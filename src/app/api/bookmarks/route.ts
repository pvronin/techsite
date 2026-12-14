import { NextResponse } from 'next/server';
import { requireAuthUser } from '../../../../server/next/route-helpers';
import { listUserBookmarks } from '../../../../server/services/account-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = requireAuthUser(request);
  if ('errorResponse' in auth) return auth.errorResponse;

  return NextResponse.json(listUserBookmarks(auth.user.id));
}
