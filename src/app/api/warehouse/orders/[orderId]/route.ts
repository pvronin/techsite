import {
  jsonFromServiceResult,
  parseAuthenticatedMutation,
} from '../../../../../../server/next/route-helpers';
import { updateWarehouseOrderStatus } from '../../../../../../server/services/warehouse-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, context: { params: Promise<{ orderId: string }> }) {
  const parsed = await parseAuthenticatedMutation(request, {
    roles: ['warehouse_keeper', 'admin'],
  });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const { orderId } = await context.params;
  return jsonFromServiceResult(
    updateWarehouseOrderStatus({
      orderId: Number(orderId),
      body: parsed.body,
    }),
    { invalidateCacheOnSuccess: true }
  );
}
