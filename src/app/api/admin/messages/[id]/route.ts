import { NextResponse } from 'next/server';
import { parseAuthenticatedMutation } from '../../../../../../server/next/route-helpers';
import { markAdminContactMessageRead } from '../../../../../../server/services/admin-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const parsed = await parseAuthenticatedMutation(request, {
    roles: ['admin'],
    allowEmptyBody: true,
  });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const { id } = await context.params;
  return NextResponse.json(markAdminContactMessageRead(Number(id)));
}
