import { requireApiUser, handleRouteError, ok, fail } from '@/lib/api';
import { zodFieldErrors } from '@/lib/client';
import { can } from '@/lib/roles';
import { updatePurchaseOrderStatus } from '@/lib/services/purchase-orders';
import { orderActionSchema } from '@/lib/validations';

const PERMISSION_BY_ACTION = {
  APPROVE: 'orders.approve',
  CANCEL: 'orders.cancel',
  RECEIVE: 'orders.receive',
} as const;

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const parsed = orderActionSchema.safeParse(body);
  if (!parsed.success) {
    return fail('Aksi pesanan tidak valid.', 422, zodFieldErrors(parsed.error));
  }

  const permission = PERMISSION_BY_ACTION[parsed.data.action];
  if (!can(auth.user.role, permission)) {
    return fail('Anda tidak memiliki hak akses untuk tindakan ini.', 403);
  }

  try {
    const { id } = await context.params;
    const result = await updatePurchaseOrderStatus(id, parsed.data, auth.user);
    return ok(result);
  } catch (error) {
    return handleRouteError('orders/update', error);
  }
}
