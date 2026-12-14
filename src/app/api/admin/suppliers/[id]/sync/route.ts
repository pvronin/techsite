import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
} from '../../../../../../../server/next/route-helpers';
import { syncAdminSupplier } from '../../../../../../../server/services/suppliers-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const parsed = await parseAuthenticatedMutation(request, {
    roles: ['admin'],
    allowEmptyBody: true,
  });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const { id } = await context.params;
  return jsonFromServiceResult(
    await syncAdminSupplier({
      actor: parsed.user,
      supplierId: Number(id),
    }),
    { invalidateCacheOnSuccess: true }
  );
}
