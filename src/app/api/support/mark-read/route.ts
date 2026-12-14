import { NextResponse } from 'next/server';
import { parseAuthenticatedMutation } from '../../../../../server/next/route-helpers';
import { markUserSupportRepliesRead } from '../../../../../server/services/account-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const parsed = await parseAuthenticatedMutation(request, { allowEmptyBody: true });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  return NextResponse.json(markUserSupportRepliesRead(parsed.user.id));
}
