import {
  jsonFromServiceResult,
  requireRolesUser,
} from '../../../../../../../server/next/route-helpers';
import { exportAdminSupplierProductsCsv } from '../../../../../../../server/services/suppliers-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = requireRolesUser(request, ['admin']);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await context.params;
  return jsonFromServiceResult(exportAdminSupplierProductsCsv(Number(id)));
}
