import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
} from '../../../../../../../../server/next/route-helpers';
import { reviewSingleAdminSupplierProduct } from '../../../../../../../../server/services/suppliers-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request, context: { params: Promise<{ productId: string }> }) {
  const parsed = await parseAuthenticatedMutation(request, { roles: ['admin'] });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const { productId } = await context.params;
  return jsonFromServiceResult(
    await reviewSingleAdminSupplierProduct({
      actor: parsed.user,
      supplierProductId: Number(productId),
      body: parsed.body,
    }),
    { invalidateCacheOnSuccess: true }
  );
}
