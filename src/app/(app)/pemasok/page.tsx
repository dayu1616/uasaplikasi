import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { guardPermission } from '@/lib/page-guard';
import { getSuppliersPageData } from '@/lib/services/suppliers';
import { SuppliersView } from './suppliers-view';

export const metadata = { title: 'Pemasok' };
export const dynamic = 'force-dynamic';

export default async function SuppliersPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  guardPermission(user.role, 'suppliers.view', '/pemasok');

  const data = await getSuppliersPageData();
  return <SuppliersView data={data} />;
}
