import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { guardPermission } from '@/lib/page-guard';
import { getForecastPayload } from '@/lib/services/forecast';
import { ForecastView } from './forecast-view';

export const metadata = { title: 'Prediksi Stok' };
export const dynamic = 'force-dynamic';

export default async function ForecastPage({
  searchParams,
}: {
  searchParams: Promise<{ produk?: string | string[] }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  guardPermission(user.role, 'forecast.view', '/prediksi');

  const [payload, params] = await Promise.all([getForecastPayload(), searchParams]);
  const initialProductId = typeof params.produk === 'string' ? params.produk : null;

  return <ForecastView payload={payload} role={user.role} initialProductId={initialProductId} />;
}
