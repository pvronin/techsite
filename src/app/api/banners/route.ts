import { NextResponse } from 'next/server';
import { getPublicBannersPayload } from '../../../../server/services/account-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(getPublicBannersPayload());
}
