import { NextResponse } from 'next/server';
import {
  parseJsonBodyWithLimit,
  resolveSessionUserFromRequest,
  verifyNextCsrfOrigin,
} from '../../../../../server/next/route-helpers';
import {
  cancelCustomerReturnRequest,
  updateStaffReturnRequest,
} from '../../../../../server/services/returns-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrfError = verifyNextCsrfOrigin(request);
  if (csrfError) return csrfError;

  const user = resolveSessionUserFromRequest(request);
  if (!user) {
    return NextResponse.json(
      { error: 'برای دسترسی به این بخش وارد حساب کاربری شوید' },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const requestId = Number(id);

  const parsed = await parseJsonBodyWithLimit(request, 64 * 1024);
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const rawBody =
    parsed.data && typeof parsed.data === 'object' ? (parsed.data as Record<string, unknown>) : {};

  if (rawBody.action === 'cancel' && user.role === 'customer') {
    const result = cancelCustomerReturnRequest({ user, requestId });
    return NextResponse.json(result.body, { status: result.status });
  }

  if (user.role !== 'admin' && user.role !== 'warehouse_keeper') {
    return NextResponse.json(
      { error: 'شما مجوز به‌روزرسانی وضعیت مرجوعی و گارانتی را ندارید' },
      { status: 403 }
    );
  }

  const result = await updateStaffReturnRequest({ actor: user, requestId, body: rawBody });
  return NextResponse.json(result.body, { status: result.status });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrfError = verifyNextCsrfOrigin(request);
  if (csrfError) return csrfError;

  const user = resolveSessionUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: 'برای لغو درخواست وارد حساب کاربری شوید' }, { status: 401 });
  }

  const { id } = await context.params;
  const result = cancelCustomerReturnRequest({ user, requestId: Number(id) });
  return NextResponse.json(result.body, { status: result.status });
}
