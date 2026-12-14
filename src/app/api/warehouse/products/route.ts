import { NextResponse } from 'next/server';
import { requireRolesUser } from '../../../../../server/next/route-helpers';
import { listWarehouseProducts } from '../../../../../server/services/warehouse-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = requireRolesUser(request, ['warehouse_keeper', 'admin']);
  if ('errorResponse' in auth) return auth.errorResponse;

  const url = new URL(request.url);
  return NextResponse.json(listWarehouseProducts(url.searchParams));
}
