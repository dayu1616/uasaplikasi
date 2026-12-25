import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { guardPermission } from '@/lib/page-guard';
import { getImpactData } from '@/lib/services/impact';
import { ImpactView } from './impact-view';

export const metadata = { title: 'Dampak Bisnis' };
export const dynamic = 'force-dynamic';

export default async function ImpactPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  guardPermission(user.role, 'impact.view', '/dampak');

  const data = await getImpactData();
  return <ImpactView data={data} />;
}
