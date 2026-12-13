import { NextResponse } from 'next/server';
import { getHomepageData } from '../../../../../server/services/storefront-data';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(getHomepageData());
}
