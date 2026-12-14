import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
} from '../../../../../../../../server/next/route-helpers';
import { bulkReviewAdminSupplierProducts } from '../../../../../../../../server/services/suppliers-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const parsed = await parseAuthenticatedMutation(request, { roles: ['admin'] });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const { id } = await context.params;
  return jsonFromServiceResult(
    await bulkReviewAdminSupplierProducts({
      actor: parsed.user,
      supplierId: Number(id),
      body: parsed.body,
    }),
    { invalidateCacheOnSuccess: true }
  );
}
