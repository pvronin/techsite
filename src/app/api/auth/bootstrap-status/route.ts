import { NextResponse } from 'next/server';
import { getAuthBootstrapStatus } from '../../../../../server/services/auth-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(getAuthBootstrapStatus());
}
