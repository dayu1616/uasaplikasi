import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { guardPermission } from '@/lib/page-guard';
import { parseReportRange } from '@/lib/report-range';
import { getReportData } from '@/lib/services/reports';
import { ReportsView, type ReportsInitialError } from './reports-view';

export const metadata = { title: 'Laporan' };
export const dynamic = 'force-dynamic';

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[]; to?: string | string[] }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  guardPermission(user.role, 'reports.view', '/laporan');

  const params = await searchParams;
  const from = typeof params.from === 'string' ? params.from : undefined;
  const to = typeof params.to === 'string' ? params.to : undefined;
  const parsed = parseReportRange(from, to);

  if (!parsed.ok) {
    const initialError: ReportsInitialError = { message: parsed.error, fields: parsed.fields };
    return (
      <ReportsView
        initialData={null}
        initialFrom={typeof from === 'string' ? from : ''}
        initialTo={typeof to === 'string' ? to : ''}
        initialError={initialError}
      />
    );
  }

  const data = await getReportData(parsed);

  return (
    <ReportsView
      initialData={data}
      initialFrom={parsed.range.fromKey}
      initialTo={parsed.range.toKey}
      initialError={null}
    />
  );
}
