import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { guardPermission } from '@/lib/page-guard';
import { getOrdersPageData } from '@/lib/services/purchase-orders';
import { OrdersView } from './orders-view';

export const metadata = { title: 'Pemesanan' };
export const dynamic = 'force-dynamic';

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[]; produk?: string | string[]; order?: string | string[] }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  guardPermission(user.role, 'orders.view', '/pemesanan');

  const [data, params] = await Promise.all([getOrdersPageData(), searchParams]);
  const initialTab = params.tab === 'pesanan' ? 'pesanan' : 'rekomendasi';
  const initialProductId = typeof params.produk === 'string' ? params.produk : null;
  const initialOrderId = typeof params.order === 'string' ? params.order : null;

  return (
    <OrdersView
      initialData={data}
      role={user.role}
      initialTab={initialTab}
      initialProductId={initialProductId}
      initialOrderId={initialOrderId}
    />
  );
}
