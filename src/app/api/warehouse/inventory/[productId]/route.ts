import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
} from '../../../../../../server/next/route-helpers';
import { updateWarehouseInventory } from '../../../../../../server/services/warehouse-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, context: { params: Promise<{ productId: string }> }) {
  const parsed = await parseAuthenticatedMutation(request, {
    roles: ['warehouse_keeper', 'admin'],
  });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const { productId } = await context.params;
  return jsonFromServiceResult(
    updateWarehouseInventory({
      actorId: parsed.user.id,
      productId: Number(productId),
      body: parsed.body,
    }),
    { invalidateCacheOnSuccess: true }
  );
}
