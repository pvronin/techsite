import { NextResponse } from 'next/server';
import { resolveSessionUserFromRequest } from '../../../../../server/next/route-helpers';
import { listCustomerReturnRequests } from '../../../../../server/services/returns-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const user = resolveSessionUserFromRequest(request);
  if (!user) {
    return NextResponse.json(
      { error: 'برای دسترسی به سوابق مرجوعی و گارانتی وارد حساب کاربری شوید' },
      { status: 401 }
    );
  }

  return NextResponse.json(listCustomerReturnRequests(user.id));
}
