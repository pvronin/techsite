import { NextResponse } from 'next/server';
import { getProductSuggestionsPayload } from '../../../../../server/services/products-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = url.searchParams.get('q') || '';
  const limit = Number(url.searchParams.get('limit')) || 7;
  return NextResponse.json(getProductSuggestionsPayload(q, limit));
}
