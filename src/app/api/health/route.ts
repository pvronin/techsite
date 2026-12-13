import { NextResponse } from 'next/server';
import { getServerContext } from '../../../../server/db/bootstrap';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  getServerContext();
  return NextResponse.json({ ok: true });
}
