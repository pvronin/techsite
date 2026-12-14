import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
} from '../../../../../../server/next/route-helpers';
import { updateAdminOrder } from '../../../../../../server/services/admin-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const parsed = await parseAuthenticatedMutation(request, { roles: ['admin'] });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const { id } = await context.params;
  return jsonFromServiceResult(
    updateAdminOrder({
      actor: parsed.user,
      orderId: Number(id),
      body: parsed.body,
    }),
    { invalidateCacheOnSuccess: true }
  );
}
