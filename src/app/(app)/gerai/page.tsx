import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { guardPermission } from '@/lib/page-guard';
import { getStoresPageData } from '@/lib/services/stores';
import { StoresView } from './stores-view';

export const metadata = { title: 'Stok per Gerai' };
export const dynamic = 'force-dynamic';

export default async function StoresPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  guardPermission(user.role, 'stores.view', '/gerai');

  const data = await getStoresPageData();
  return <StoresView data={data} />;
}
