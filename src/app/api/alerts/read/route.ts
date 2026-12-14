import { NextResponse } from 'next/server';
import { parseAuthenticatedMutation } from '../../../../../server/next/route-helpers';
import { markUserAlertsRead } from '../../../../../server/services/account-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(request: Request) {
  const parsed = await parseAuthenticatedMutation(request, { allowEmptyBody: true });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  return NextResponse.json(markUserAlertsRead(parsed.user.id, parsed.body));
}
