import type { NextRequest } from 'next/server';
import { requireApiUser, handleRouteError, fail } from '@/lib/api';
import { parseReportRange } from '@/lib/report-range';
import { getReportData } from '@/lib/services/reports';
import { generateReportPdf } from '@/lib/export/report-pdf';
import { generateReportExcel } from '@/lib/export/report-excel';

export async function GET(request: NextRequest) {
  const auth = await requireApiUser(['ADMIN', 'MANAGER']);
  if (auth.error) return auth.error;

  const format = request.nextUrl.searchParams.get('format') === 'xlsx' ? 'xlsx' : request.nextUrl.searchParams.get('format') === 'pdf' ? 'pdf' : null;
  if (!format) {
    return fail('Format unduhan tidak dikenal. Pilih PDF atau Excel.', 400);
  }

  const parsed = parseReportRange(request.nextUrl.searchParams.get('from'), request.nextUrl.searchParams.get('to'));
  if (!parsed.ok) return fail(parsed.error, 422, parsed.fields);

  try {
    const report = await getReportData(parsed);
    const baseName = `Laporan-Stoqo-${parsed.range.fromKey}-${parsed.range.toKey}`;
    if (format === 'pdf') {
      const bytes = await generateReportPdf(report);
      return new Response(Buffer.from(bytes), {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${baseName}.pdf"`,
          'Cache-Control': 'no-store',
        },
      });
    }
    const bytes = await generateReportExcel(report);
    return new Response(Buffer.from(bytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${baseName}.xlsx"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return handleRouteError('reports/export', error);
  }
}
