import { NextResponse } from 'next/server';
import {
  parseJsonBodyWithLimit,
  resolveSessionUserFromRequest,
  verifyNextCsrfOrigin,
} from '../../../../server/next/route-helpers';
import { createCustomerOrder } from '../../../../server/services/orders-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const csrfError = verifyNextCsrfOrigin(request);
  if (csrfError) return csrfError;

  const user = resolveSessionUserFromRequest(request);
  if (!user) {
    return NextResponse.json(
      { error: 'برای دسترسی به این بخش وارد حساب کاربری شوید' },
      { status: 401 }
    );
  }

  const parsed = await parseJsonBodyWithLimit(request, 256 * 1024);
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const result = createCustomerOrder({ user, body: parsed.data });
  return NextResponse.json(result.body, { status: result.status });
}
