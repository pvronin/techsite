import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
} from '../../../../../../../server/next/route-helpers';
import { replyAdminSupportTicket } from '../../../../../../../server/services/admin-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const parsed = await parseAuthenticatedMutation(request, { roles: ['admin'] });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const { id } = await context.params;
  return jsonFromServiceResult(
    replyAdminSupportTicket({
      actor: parsed.user,
      ticketId: Number(id),
      body: parsed.body,
    })
  );
}
