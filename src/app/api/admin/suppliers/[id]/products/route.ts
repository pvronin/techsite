import {
  jsonFromServiceResult,
  requireRolesUser,
} from '../../../../../../../server/next/route-helpers';
import { listAdminSupplierProducts } from '../../../../../../../server/services/suppliers-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = requireRolesUser(request, ['admin']);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await context.params;
  const url = new URL(request.url);
  return jsonFromServiceResult(
    listAdminSupplierProducts({
      supplierId: Number(id),
      searchParams: url.searchParams,
    })
  );
}
