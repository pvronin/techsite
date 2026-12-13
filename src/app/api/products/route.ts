import { NextResponse } from 'next/server';
import { listStorefrontProductsFromParams } from '../../../../server/services/products-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL(request.url);
  return NextResponse.json(listStorefrontProductsFromParams(url.searchParams));
}
