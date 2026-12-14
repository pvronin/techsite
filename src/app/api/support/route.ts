import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
} from '../../../../server/next/route-helpers';
import { createUserSupportTicket } from '../../../../server/services/account-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const parsed = await parseAuthenticatedMutation(request);
  if ('errorResponse' in parsed) return parsed.errorResponse;

  return jsonFromServiceResult(
    createUserSupportTicket({ userId: parsed.user.id, body: parsed.body })
  );
}
