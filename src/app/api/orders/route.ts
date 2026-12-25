import { requireApiUser, handleRouteError, ok, fail } from '@/lib/api';
import { zodFieldErrors } from '@/lib/client';
import { createPurchaseOrder, getOrdersPageData } from '@/lib/services/purchase-orders';
import { createOrderSchema } from '@/lib/validations';

export async function GET() {
  const auth = await requireApiUser(['ADMIN', 'MANAGER', 'PURCHASING']);
  if (auth.error) return auth.error;
  try {
    return ok(await getOrdersPageData());
  } catch (error) {
    return handleRouteError('orders/list', error);
  }
}

export async function POST(request: Request) {
  const auth = await requireApiUser(['ADMIN', 'PURCHASING']);
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return fail('Periksa kembali jumlah pesanan yang diisi.', 422, zodFieldErrors(parsed.error));
  }

  try {
    const result = await createPurchaseOrder(parsed.data, auth.user);
    return ok(result, 201);
  } catch (error) {
    return handleRouteError('orders/create', error);
  }
}
