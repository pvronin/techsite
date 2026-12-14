import { NextResponse } from 'next/server';
import { parseAuthenticatedMutation } from '../../../../../../server/next/route-helpers';
import { seedDefaultAdminSuppliers } from '../../../../../../server/services/suppliers-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const parsed = await parseAuthenticatedMutation(request, {
    roles: ['admin'],
    allowEmptyBody: true,
  });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  return NextResponse.json(seedDefaultAdminSuppliers(parsed.user));
}
