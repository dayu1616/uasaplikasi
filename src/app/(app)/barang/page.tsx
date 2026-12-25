import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { getProductsPageData } from '@/lib/services/products';
import { STOCK_FILTER_OPTIONS, type StockFilterKey } from '@/lib/utils';
import { ProductsView } from './products-view';

export const metadata = { title: 'Data Barang' };
export const dynamic = 'force-dynamic';

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{
    produk?: string | string[];
    tambah?: string | string[];
    status?: string | string[];
    kategori?: string | string[];
  }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const [data, params] = await Promise.all([getProductsPageData(), searchParams]);
  const initialProductId = typeof params.produk === 'string' ? params.produk : null;
  const initialAdd = params.tambah === '1';

  const statusParam = typeof params.status === 'string' ? params.status : null;
  const initialStatus: StockFilterKey =
    STOCK_FILTER_OPTIONS.find((option) => option.value === statusParam)?.value ?? 'ALL';

  const categoryParam = typeof params.kategori === 'string' ? params.kategori : null;
  const initialCategoryId = data.categories.some((category) => category.id === categoryParam) ? categoryParam! : 'ALL';

  return (
    <ProductsView
      initialData={data}
      role={user.role}
      initialProductId={initialProductId}
      initialAdd={initialAdd}
      initialStatus={initialStatus}
      initialCategoryId={initialCategoryId}
    />
  );
}
