import { requireApiUser, handleRouteError, ok, fail } from '@/lib/api';
import { zodFieldErrors } from '@/lib/client';
import { deleteProduct, getProductDetailById, updateProduct } from '@/lib/services/products';
import { productUpdateSchema } from '@/lib/validations';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;
  try {
    const { id } = await context.params;
    const product = await getProductDetailById(id);
    if (!product) return fail('Barang tidak ditemukan. Mungkin sudah dihapus.', 404);
    return ok(product);
  } catch (error) {
    return handleRouteError('products/detail', error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser(['ADMIN', 'WAREHOUSE']);
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const parsed = productUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return fail('Periksa kembali data barang yang diisi.', 422, zodFieldErrors(parsed.error));
  }

  try {
    const { id } = await context.params;
    const result = await updateProduct(id, parsed.data, auth.user);
    return ok(result);
  } catch (error) {
    return handleRouteError('products/update', error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser(['ADMIN']);
  if (auth.error) return auth.error;
  try {
    const { id } = await context.params;
    const result = await deleteProduct(id);
    return ok(result);
  } catch (error) {
    return handleRouteError('products/delete', error);
  }
}
