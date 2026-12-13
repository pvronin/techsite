import { NextResponse } from 'next/server';
import { resolveSessionUserFromRequest } from '../../../../../server/next/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const user = resolveSessionUserFromRequest(request);
  return NextResponse.json({ user: user || null });
}
