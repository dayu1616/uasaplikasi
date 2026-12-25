import { requireApiUser, handleRouteError, ok, fail } from '@/lib/api';
import { zodFieldErrors } from '@/lib/client';
import { createProduct, getProductsPageData } from '@/lib/services/products';
import { productSchema } from '@/lib/validations';

export async function GET() {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;
  try {
    return ok(await getProductsPageData());
  } catch (error) {
    return handleRouteError('products/list', error);
  }
}

export async function POST(request: Request) {
  const auth = await requireApiUser(['ADMIN', 'WAREHOUSE']);
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const parsed = productSchema.safeParse(body);
  if (!parsed.success) {
    return fail('Periksa kembali data barang yang diisi.', 422, zodFieldErrors(parsed.error));
  }

  try {
    const result = await createProduct(parsed.data, auth.user);
    return ok(result, 201);
  } catch (error) {
    return handleRouteError('products/create', error);
  }
}
