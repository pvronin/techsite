import { NextResponse } from 'next/server';
import { resolveSessionUserFromRequest } from '../../../../../server/next/route-helpers';
import { listCustomerOrders } from '../../../../../server/services/orders-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const user = resolveSessionUserFromRequest(request);
  if (!user) {
    return NextResponse.json(
      { error: 'برای دسترسی به این بخش وارد حساب کاربری شوید' },
      { status: 401 }
    );
  }

  const url = new URL(request.url);
  const page = Number(url.searchParams.get('page'));
  const pageSize = Number(url.searchParams.get('pageSize'));

  return NextResponse.json(
    listCustomerOrders({
      userId: user.id,
      page: Number.isFinite(page) ? page : 1,
      pageSize: Number.isFinite(pageSize) ? pageSize : 10,
    })
  );
}
