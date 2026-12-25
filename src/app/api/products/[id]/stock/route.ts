import { requireApiUser, handleRouteError, ok, fail } from '@/lib/api';
import { zodFieldErrors } from '@/lib/client';
import { adjustStock } from '@/lib/services/products';
import { stockMovementSchema } from '@/lib/validations';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser(['ADMIN', 'WAREHOUSE']);
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const parsed = stockMovementSchema.safeParse(body);
  if (!parsed.success) {
    return fail('Periksa kembali jumlah dan catatan pergerakan stok.', 422, zodFieldErrors(parsed.error));
  }

  try {
    const { id } = await context.params;
    const result = await adjustStock(id, parsed.data, auth.user);
    return ok(result);
  } catch (error) {
    return handleRouteError('products/stock', error);
  }
}
