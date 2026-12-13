import { NextResponse } from 'next/server';
import {
  parseJsonBodyWithLimit,
  resolveSessionUserFromRequest,
  verifyNextCsrfOrigin,
} from '../../../../server/next/route-helpers';
import {
  createCustomerReturnRequest,
  listStaffReturns,
} from '../../../../server/services/returns-service';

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
  if (user.role !== 'admin' && user.role !== 'warehouse_keeper') {
    return NextResponse.json(
      { error: 'دسترسی به مدیریت مرجوعی و گارانتی محدود به مدیر و انباردار است' },
      { status: 403 }
    );
  }

  const url = new URL(request.url);
  return NextResponse.json(listStaffReturns(url.searchParams));
}

export async function POST(request: Request) {
  const csrfError = verifyNextCsrfOrigin(request);
  if (csrfError) return csrfError;

  const user = resolveSessionUserFromRequest(request);
  if (!user) {
    return NextResponse.json(
      { error: 'برای ثبت درخواست مرجوعی یا گارانتی وارد حساب کاربری شوید' },
      { status: 401 }
    );
  }

  const parsed = await parseJsonBodyWithLimit(request, 64 * 1024);
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const result = createCustomerReturnRequest({ user, body: parsed.data });
  return NextResponse.json(result.body, { status: result.status });
}
