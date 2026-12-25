'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  CalendarClock,
  CircleCheck,
  Clock,
  Info,
  Target,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
} from 'lucide-react';
import { cn, formatCurrency, formatDecimal, formatNumber, formatPercent, formatSignedPercent } from '@/lib/utils';
import type { ImpactDataDTO, ImpactEvidence } from '@/types/stoqo';
import { PageHeader, InfoNote } from '@/components/ui/misc';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { buttonStyles } from '@/components/ui/button';

const EVIDENCE_META: Record<ImpactEvidence, { label: string; description: string; tone: BadgeTone }> = {
  DATA: {
    label: 'Data contoh',
    description: 'dihitung dari database contoh',
    tone: 'accent',
  },
  SIMULASI: {
    label: 'Simulasi',
    description: 'estimasi berbasis asumsi',
    tone: 'primary',
  },
  TARGET: {
    label: 'Target',
    description: 'target internal, belum tentu tercapai',
    tone: 'warning',
  },
};
const EVIDENCE_ORDER: ImpactEvidence[] = ['DATA', 'SIMULASI', 'TARGET'];

function EvidenceBadge({ evidence, className }: { evidence: ImpactEvidence; className?: string }) {
  const meta = EVIDENCE_META[evidence];
  return (
    <Badge tone={meta.tone} className={className}>
      {meta.label}
    </Badge>
  );
}

function ImpactMetricCard({
  label,
  value,
  unit,
  hint,
  icon,
  evidence,
  footer,
  badge,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  hint: ReactNode;
  icon: ReactNode;
  evidence: ImpactEvidence;
  footer?: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <Card className="flex min-w-0 flex-col p-5" data-evidence={evidence}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary ring-1 ring-inset ring-primary-100"
            aria-hidden="true"
          >
            {icon}
          </span>
          <h2 className="text-sm font-bold leading-snug text-ink">{label}</h2>
        </div>
        <EvidenceBadge evidence={evidence} className="shrink-0" />
      </div>

      <div className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <p className="text-[2rem] font-extrabold leading-none tracking-[-0.03em] text-ink tabular">{value}</p>
        {unit ? <span className="text-sm font-semibold text-ink-2">{unit}</span> : null}
        {badge}
      </div>
      <p className="mt-2.5 text-sm leading-relaxed text-ink-2">{hint}</p>

      {footer ? <div className="mt-4 border-t border-line pt-3.5 text-xs leading-relaxed text-ink-2">{footer}</div> : null}
    </Card>
  );
}

export function ImpactView({ data }: { data: ImpactDataDTO }) {
  const { stockout, waste, efficiency, cost } = data;
  const stockoutDown = stockout.changePercent !== null && stockout.changePercent <= 0;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={
          <>
            <Target className="h-4 w-4" aria-hidden="true" />
            Dampak bisnis · ringkasan untuk investor
          </>
        }
        title="Dampak Bisnis"
        description="Ringkasan manfaat operasional Stoqo: perubahan kejadian kehabisan stok, target pengurangan barang terbuang, efisiensi waktu, dan potensi penghematan biaya — lengkap dengan sumber setiap angka."
        actions={
          <Link href="/prediksi" className={buttonStyles({ variant: 'secondary' })}>
            <TrendingUp className="h-4 w-4" aria-hidden="true" />
            Lihat Prediksi Stok
          </Link>
        }
      />

      {/* Legenda sumber angka */}
      <section
        aria-label="Cara membaca angka di halaman ini"
        className="flex flex-col gap-3 rounded-panel border border-line bg-surface px-4 py-3.5 shadow-card"
      >
        <p className="flex items-center gap-2 text-sm font-bold text-ink">
          <Info className="h-4 w-4 text-primary" aria-hidden="true" />
          Cara membaca angka di halaman ini
        </p>
        <ul className="flex flex-col gap-2 text-xs leading-relaxed text-ink-2 sm:flex-row sm:flex-wrap sm:gap-x-5 sm:gap-y-1.5">
          {EVIDENCE_ORDER.map((key) => (
            <li key={key} className="flex items-center gap-2">
              <Badge tone={EVIDENCE_META[key].tone} className="shrink-0">
                {EVIDENCE_META[key].label}
              </Badge>
              <span>{EVIDENCE_META[key].description}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Empat metrik utama */}
      <section aria-label="Metrik dampak bisnis" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ImpactMetricCard
          label="Kejadian Kehabisan Stok"
          value={formatNumber(stockout.current)}
          unit="kejadian"
          icon={<TriangleAlert className="h-5 w-5" />}
          evidence="DATA"
          hint={
            <span>
              30 hari terakhir ({data.currentPeriodLabel}). Sebelumnya {formatNumber(stockout.previous)} kejadian pada{' '}
              {data.previousPeriodLabel}.
            </span>
          }
          badge={
            stockout.changePercent !== null ? (
              <span
                className={cn(
                  'inline-flex items-center gap-0.5 rounded-pill border px-2 py-0.5 text-xs font-bold tabular',
                  stockoutDown
                    ? 'border-success-line bg-success-soft text-success-700'
                    : 'border-danger-line bg-danger-soft text-danger-700'
                )}
              >
                {stockoutDown ? <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" /> : <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />}
                {formatSignedPercent(stockout.changePercent)}
              </span>
            ) : (
              <Badge tone="neutral">Tanpa pembanding</Badge>
            )
          }
          footer={
            <span className="flex items-start gap-2">
              <CircleCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
              <span>
                <span className="font-semibold text-ink">{formatNumber(stockout.avoided)} kejadian dicegah</span> dibanding periode sebelumnya
                · setara potensi penjualan tidak hilang {formatCurrency(cost.stockoutSaving, true)}.
              </span>
            </span>
          }
        />

        <ImpactMetricCard
          label="Barang Terbuang"
          value={
            <span>
              <span aria-hidden="true">−</span>
              <span className="sr-only">minus </span>
              {waste.targetReductionPercent}%
            </span>
          }
          unit="target penurunan"
          icon={<TrendingDown className="h-5 w-5" />}
          evidence="TARGET"
          hint={
            <span>
              Target pengurangan barang kedaluwarsa dan mendekati kedaluwarsa. Saat ini{' '}
              <span className="font-semibold text-ink">{formatNumber(waste.riskUnits)} unit</span> berisiko terbuang.
            </span>
          }
          footer={
            <span className="flex flex-col gap-1.5">
              <span className="flex items-center justify-between gap-2">
                <span>Kedaluwarsa</span>
                <span className="font-semibold text-ink tabular">
                  {formatNumber(waste.expiredUnits)} unit · {formatCurrency(waste.expiredValue, true)}
                </span>
              </span>
              <span className="flex items-center justify-between gap-2">
                <span>Mendekati kedaluwarsa</span>
                <span className="font-semibold text-ink tabular">
                  {formatNumber(waste.nearExpiryUnits)} unit · {formatCurrency(waste.nearExpiryValue, true)}
                </span>
              </span>
              <span className="mt-1 flex items-center justify-between gap-2 border-t border-line pt-1.5">
                <span>Potensi dihemat (target)</span>
                <span className="font-bold text-primary-700 tabular">{formatCurrency(waste.targetSavingValue, true)}</span>
              </span>
            </span>
          }
        />

        <ImpactMetricCard
          label="Efisiensi Waktu"
          value={formatDecimal(efficiency.hoursSavedPerMonth, 1)}
          unit="jam / bulan"
          icon={<Clock className="h-5 w-5" />}
          evidence="SIMULASI"
          hint={
            <span>
              Hemat <span className="font-semibold text-ink">{formatPercent(efficiency.efficiencyPercent, 1)}</span> waktu pencatatan stok dan
              rekap laporan dibanding proses manual.
            </span>
          }
          footer={
            <span className="flex flex-col gap-1.5">
              <span className="flex items-center justify-between gap-2">
                <span>Manual</span>
                <span className="font-semibold text-ink tabular">{formatDecimal(efficiency.manualHoursPerMonth, 1)} jam</span>
              </span>
              <span className="flex items-center justify-between gap-2">
                <span>Dengan Stoqo</span>
                <span className="font-semibold text-primary-700 tabular">{formatDecimal(efficiency.stoqoHoursPerMonth, 1)} jam</span>
              </span>
              <span className="mt-1 border-t border-line pt-1.5">
                Dari {formatNumber(efficiency.transactions30)} transaksi stok 30 hari terakhir dan rekap laporan mingguan.
              </span>
            </span>
          }
        />

        <ImpactMetricCard
          label="Potensi Penghematan Biaya"
          value={formatCurrency(cost.totalMonthlySaving, true)}
          unit="/ bulan"
          icon={<Banknote className="h-5 w-5" />}
          evidence="SIMULASI"
          hint={
            <span>
              Setara <span className="font-semibold text-ink">{formatCurrency(cost.totalAnnualSaving, true)} per tahun</span> bila seluruh
              potensi terealisasi.
            </span>
          }
          footer={
            <span className="flex flex-col gap-1.5">
              <span className="flex items-center justify-between gap-2">
                <span>Barang terbuang (target)</span>
                <span className="font-semibold text-ink tabular">{formatCurrency(cost.wasteSaving, true)}</span>
              </span>
              <span className="flex items-center justify-between gap-2">
                <span>Tenaga kerja</span>
                <span className="font-semibold text-ink tabular">{formatCurrency(cost.laborSaving, true)}</span>
              </span>
              <span className="flex items-center justify-between gap-2">
                <span>Penjualan tidak hilang</span>
                <span className="font-semibold text-ink tabular">{formatCurrency(cost.stockoutSaving, true)}</span>
              </span>
            </span>
          }
        />
      </section>

      {/* Metodologi & asumsi */}
      <Card>
        <CardHeader
          title="Metodologi & Asumsi"
          description="Semua parameter yang dipakai untuk menghitung dampak di halaman ini ditampilkan terbuka agar mudah diverifikasi."
          action={
            <span className="inline-flex items-center gap-1.5 rounded-pill border border-line bg-inset px-2.5 py-1 text-xs font-semibold text-ink-2">
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              Periode: 30 hari
            </span>
          }
        />
        <CardBody className="pt-4">
          <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {data.assumptions.map((item, index) => (
              <li key={item.label} className="flex items-start gap-3 rounded-panel border border-line bg-inset/50 px-3.5 py-3">
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-100 text-xs font-bold text-primary-700 tabular"
                  aria-hidden="true"
                >
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink-2">{item.label}</p>
                  <p className="mt-0.5 text-sm font-bold leading-snug text-ink">{item.value}</p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-3">{item.note}</p>
                </div>
              </li>
            ))}
          </ol>
        </CardBody>
      </Card>

      <InfoNote tone="warning" icon={<TriangleAlert className="h-4 w-4" />}>
        <span className="font-semibold text-ink">Catatan penting:</span> Stoqo adalah konsep internal (prototipe) dengan data contoh. Angka
        berlabel <span className="font-semibold text-ink">Data contoh</span> dihitung dari database contoh; angka berlabel{' '}
        <span className="font-semibold text-ink">Simulasi</span> adalah estimasi berbasis asumsi; angka berlabel{' '}
        <span className="font-semibold text-ink">Target</span> adalah target internal yang belum tentu tercapai. Hasil nyata bergantung pada
        volume transaksi, kedisiplinan pencatatan, dan kondisi operasional tiap gerai.
      </InfoNote>
    </div>
  );
}
