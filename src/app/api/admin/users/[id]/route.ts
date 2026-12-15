import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
} from '../../../../../../server/next/route-helpers';
import { updateAdminUser } from '../../../../../../server/services/admin-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const parsed = await parseAuthenticatedMutation(request, { roles: ['admin'] });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const { id } = await context.params;
  return jsonFromServiceResult(
    updateAdminUser({
      actor: parsed.user,
      userId: Number(id),
      body: parsed.body,
    }),
    { invalidateCacheOnSuccess: true }
  );
}
