'use client';

import { useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  BarChart3,
  CalendarDays,
  CalendarRange,
  FileSpreadsheet,
  FileText,
  History,
  Info,
  PackageX,
  RefreshCw,
  ShoppingBag,
  TrendingDown,
  Trophy,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ApiClientError, apiFetch, getErrorMessage } from '@/lib/client';
import { TRANSACTION_TYPE_TONE } from '@/lib/orders';
import { parseReportRange } from '@/lib/report-range';
import {
  addDays,
  cn,
  dayKey,
  formatCompact,
  formatCurrency,
  formatDateOnly,
  formatDateTime,
  formatDecimal,
  formatNumber,
  parseDayKey,
  todayKey,
} from '@/lib/utils';
import type { ReportData, ReportProductRow } from '@/types/stoqo';
import { PageHeader, StatCard, EmptyState, ErrorState, InfoNote, Skeleton } from '@/components/ui/misc';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button, buttonStyles } from '@/components/ui/button';
import { Field, FormError } from '@/components/ui/field';
import { Pagination } from '@/components/ui/pagination';

export interface ReportsInitialError {
  message: string;
  fields: Record<string, string>;
}

type TxnType = ReportData['transactions'][number]['type'];
type TxnFilter = 'ALL' | TxnType;

const PRESETS = [
  { days: 7, label: '7 Hari Terakhir' },
  { days: 30, label: '30 Hari Terakhir' },
  { days: 90, label: '90 Hari Terakhir' },
] as const;

const TXN_PAGE_SIZE = 10;

const TXN_FILTERS: { value: TxnFilter; label: string }[] = [
  { value: 'ALL', label: 'Semua' },
  { value: 'IN', label: 'Barang Masuk' },
  { value: 'RECEIPT', label: 'Pesanan Diterima' },
  { value: 'OUT', label: 'Barang Keluar' },
  { value: 'SALE', label: 'Penjualan' },
  { value: 'ADJUSTMENT', label: 'Penyesuaian' },
];

function presetRange(days: number): { fromKey: string; toKey: string } {
  const toKey = todayKey();
  const fromKey = dayKey(addDays(parseDayKey(toKey), -(days - 1)));
  return { fromKey, toKey };
}

/* --------------------------------- Tooltip -------------------------------- */

function SalesTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload?: ReportData['dailySales'][number] }>;
}) {
  if (!active || !payload?.length || !payload[0]?.payload) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-panel border border-line bg-white px-3.5 py-2.5 shadow-popover">
      <p className="text-xs font-semibold text-ink-3">
        {formatDateOnly(point.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
      </p>
      <p className="mt-1 text-sm font-bold text-ink tabular">{formatNumber(point.units)} unit terjual</p>
      <p className="text-xs text-ink-2 tabular">Pendapatan {formatCurrency(point.revenue)}</p>
    </div>
  );
}

function MovementTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload?: ReportData['stockMovement'][number] }>;
}) {
  if (!active || !payload?.length || !payload[0]?.payload) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-panel border border-line bg-white px-3.5 py-2.5 shadow-popover">
      <p className="text-xs font-semibold text-ink-3">
        {formatDateOnly(point.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
      </p>
      <p className="mt-1 flex items-center gap-2 text-sm font-bold text-success tabular">
        <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
        Masuk: {formatNumber(point.masuk)} unit
      </p>
      <p className="mt-1 flex items-center gap-2 text-sm font-bold text-warning tabular">
        <span className="h-2 w-2 rounded-full bg-warning-bright" aria-hidden="true" />
        Keluar: {formatNumber(point.keluar)} unit
      </p>
    </div>
  );
}

/* ------------------------------ Daftar peringkat ---------------------------- */

function ProductRankingCard({
  title,
  description,
  rows,
  variant,
  emptyText,
  footnote,
}: {
  title: string;
  description: string;
  rows: ReportProductRow[];
  variant: 'top' | 'bottom';
  emptyText: string;
  footnote?: string;
}) {
  const maxUnits = Math.max(1, ...rows.map((row) => row.unitsSold));
  const Icon = variant === 'top' ? Trophy : TrendingDown;

  return (
    <Card className="flex min-w-0 flex-col overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
              variant === 'top' ? 'bg-primary-50 text-primary' : 'bg-inset text-ink-2'
            )}
            aria-hidden="true"
          >
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-bold tracking-[-0.01em] text-ink">{title}</h2>
            <p className="mt-0.5 text-sm text-ink-2">{description}</p>
          </div>
        </div>
        <Badge tone={variant === 'top' ? 'primary' : 'neutral'}>Unit terjual</Badge>
      </div>

      {rows.length === 0 ? (
        <EmptyState title={emptyText} className="py-10" />
      ) : (
        <ol className="mt-4 divide-y divide-line border-t border-line">
          {rows.map((row, index) => {
            const width = row.unitsSold > 0 ? Math.max(4, Math.round((row.unitsSold / maxUnits) * 100)) : 0;
            return (
              <li key={row.productId} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                <span
                  className={cn(
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular',
                    variant === 'top' && index === 0
                      ? 'bg-primary text-white'
                      : variant === 'top'
                        ? 'bg-primary-50 text-primary-700'
                        : 'bg-inset text-ink-2'
                  )}
                  aria-label={`Peringkat ${index + 1}`}
                >
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-ink">{row.name}</p>
                  <p className="mt-0.5 truncate text-2xs text-ink-2">
                    {row.sku} · {row.categoryName} · stok {formatNumber(row.currentStock)} {row.unit}
                  </p>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-inset" aria-hidden="true">
                    <div
                      className={cn('h-full rounded-full', variant === 'top' ? 'bg-gradient-to-r from-primary to-[#7c6cf0]' : 'bg-ink-3/60')}
                      style={{ width: `${width}%` }}
                    />
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-bold text-ink tabular">
                    {formatNumber(row.unitsSold)} <span className="text-2xs font-medium text-ink-3">{row.unit}</span>
                  </p>
                  <p className="mt-0.5 text-2xs text-ink-2 tabular" title={formatCurrency(row.revenue)}>
                    {formatCurrency(row.revenue, true)}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {footnote ? (
        <p className="mt-auto flex items-start gap-1.5 border-t border-line bg-inset/50 px-5 py-3 text-2xs leading-relaxed text-ink-3">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {footnote}
        </p>
      ) : null}
    </Card>
  );
}

/* ---------------------------------- Utama ---------------------------------- */

export function ReportsView({
  initialData,
  initialFrom,
  initialTo,
  initialError,
}: {
  initialData: ReportData | null;
  initialFrom: string;
  initialTo: string;
  initialError: ReportsInitialError | null;
}) {
  const [report, setReport] = useState<ReportData | null>(initialData);
  const [rangeInput, setRangeInput] = useState({ from: initialFrom, to: initialTo });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError?.message ?? null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>(initialError?.fields ?? {});
  const [txnFilter, setTxnFilter] = useState<TxnFilter>('ALL');
  const [txnPage, setTxnPage] = useState(1);
  const requestRef = useRef(0);

  async function loadReport(fromKey: string, toKey: string) {
    const parsed = parseReportRange(fromKey, toKey);
    if (!parsed.ok) {
      setError(parsed.error);
      setFieldErrors(parsed.fields);
      return;
    }
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setLoading(true);
    setError(null);
    setFieldErrors({});
    try {
      const data = await apiFetch<ReportData>(
        `/api/reports?from=${encodeURIComponent(parsed.range.fromKey)}&to=${encodeURIComponent(parsed.range.toKey)}`
      );
      if (requestRef.current !== requestId) return;
      setReport(data);
      setRangeInput({ from: data.range.fromKey, to: data.range.toKey });
      setTxnFilter('ALL');
      setTxnPage(1);
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}?from=${encodeURIComponent(data.range.fromKey)}&to=${encodeURIComponent(data.range.toKey)}`
      );
    } catch (caught) {
      if (requestRef.current !== requestId) return;
      if (caught instanceof ApiClientError && caught.fields) setFieldErrors(caught.fields);
      setError(getErrorMessage(caught, 'Laporan gagal dimuat. Silakan coba lagi.'));
    } finally {
      if (requestRef.current === requestId) setLoading(false);
    }
  }

  function applyPreset(days: number) {
    const range = presetRange(days);
    setRangeInput({ from: range.fromKey, to: range.toKey });
    void loadReport(range.fromKey, range.toKey);
  }

  function applyCustom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseReportRange(rangeInput.from, rangeInput.to);
    if (!parsed.ok) {
      setError(parsed.error);
      setFieldErrors(parsed.fields);
      return;
    }
    void loadReport(parsed.range.fromKey, parsed.range.toKey);
  }

  const activePreset = useMemo(() => {
    if (!report) return null;
    const found = PRESETS.find((preset) => {
      const range = presetRange(preset.days);
      return range.fromKey === report.range.fromKey && range.toKey === report.range.toKey;
    });
    return found?.days ?? null;
  }, [report]);

  const txnCounts = useMemo(() => {
    const counts: Record<TxnFilter, number> = { ALL: 0, IN: 0, OUT: 0, SALE: 0, ADJUSTMENT: 0, RECEIPT: 0 };
    for (const txn of report?.transactions ?? []) {
      counts.ALL += 1;
      counts[txn.type] += 1;
    }
    return counts;
  }, [report]);

  const filteredTxns = useMemo(() => {
    if (!report) return [];
    if (txnFilter === 'ALL') return report.transactions;
    return report.transactions.filter((txn) => txn.type === txnFilter);
  }, [report, txnFilter]);

  const txnPageCount = Math.max(1, Math.ceil(filteredTxns.length / TXN_PAGE_SIZE));
  const safeTxnPage = Math.min(txnPage, txnPageCount);
  const pagedTxns = filteredTxns.slice((safeTxnPage - 1) * TXN_PAGE_SIZE, safeTxnPage * TXN_PAGE_SIZE);

  const exportQuery = report
    ? `from=${encodeURIComponent(report.range.fromKey)}&to=${encodeURIComponent(report.range.toKey)}`
    : '';
  const exportDisabled = loading || !report;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={
          <>
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
            Laporan &amp; analitik toko
          </>
        }
        title="Laporan Penjualan & Stok"
        description="Pantau tren penjualan, pergerakan stok, produk terlaris, barang yang sering habis, dan riwayat transaksi. Unduh laporan sebagai PDF atau Excel."
        actions={
          <>
            <a
              href={exportDisabled ? undefined : `/api/reports/export?format=pdf&${exportQuery}`}
              download
              aria-disabled={exportDisabled || undefined}
              onClick={(event) => {
                if (exportDisabled) event.preventDefault();
              }}
              className={buttonStyles({ variant: 'secondary', className: exportDisabled ? 'pointer-events-none opacity-55' : '' })}
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              Unduh PDF
            </a>
            <a
              href={exportDisabled ? undefined : `/api/reports/export?format=xlsx&${exportQuery}`}
              download
              aria-disabled={exportDisabled || undefined}
              onClick={(event) => {
                if (exportDisabled) event.preventDefault();
              }}
              className={buttonStyles({ className: exportDisabled ? 'pointer-events-none opacity-55' : '' })}
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              Unduh Excel
            </a>
          </>
        }
      />

      {/* Filter periode */}
      <Card className="p-4 sm:p-5">
        <form onSubmit={applyCustom} noValidate className="flex flex-col gap-4">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
            <div className="flex flex-col gap-2">
              <p id="period-preset-label" className="text-sm font-bold text-ink">
                Periode laporan
              </p>
              <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby="period-preset-label">
                {PRESETS.map((preset) => {
                  const active = activePreset === preset.days;
                  return (
                    <button
                      key={preset.days}
                      type="button"
                      onClick={() => applyPreset(preset.days)}
                      aria-pressed={active}
                      disabled={loading}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-pill border px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-60',
                        active
                          ? 'border-primary bg-primary text-white'
                          : 'border-line bg-white text-ink-2 hover:border-line-strong hover:bg-inset hover:text-ink'
                      )}
                    >
                      <CalendarRange className="h-3.5 w-3.5" aria-hidden="true" />
                      {preset.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-2xs text-ink-3">Atau pilih rentang tanggal khusus (maksimal 366 hari).</p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start">
              <Field label="Dari tanggal" htmlFor="report-from" error={fieldErrors.from} required className="w-full sm:w-[168px]">
                <input
                  id="report-from"
                  type="date"
                  value={rangeInput.from}
                  max={rangeInput.to || undefined}
                  onChange={(event) => {
                    setRangeInput((current) => ({ ...current, from: event.target.value }));
                    if (fieldErrors.from) setFieldErrors((current) => ({ ...current, from: '' }));
                  }}
                  aria-invalid={Boolean(fieldErrors.from)}
                  className="field-input"
                  disabled={loading}
                />
              </Field>
              <Field label="Sampai tanggal" htmlFor="report-to" error={fieldErrors.to} required className="w-full sm:w-[168px]">
                <input
                  id="report-to"
                  type="date"
                  value={rangeInput.to}
                  min={rangeInput.from || undefined}
                  onChange={(event) => {
                    setRangeInput((current) => ({ ...current, to: event.target.value }));
                    if (fieldErrors.to) setFieldErrors((current) => ({ ...current, to: '' }));
                  }}
                  aria-invalid={Boolean(fieldErrors.to)}
                  className="field-input"
                  disabled={loading}
                />
              </Field>
              <div className="flex items-end sm:pt-[26px]">
                <Button type="submit" loading={loading} className="h-11 w-full sm:w-auto">
                  {!loading ? <RefreshCw className="h-4 w-4" aria-hidden="true" /> : null}
                  Terapkan
                </Button>
              </div>
            </div>
          </div>

          {error ? <FormError message={error} /> : null}

          {report && !loading ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-3 text-sm text-ink-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                <CalendarDays className="h-4 w-4 text-primary" aria-hidden="true" />
                {report.range.rangeLabel}
              </span>
              <span className="text-ink-3" aria-hidden="true">
                ·
              </span>
              <span className="tabular">{report.range.days} hari</span>
              <span className="text-ink-3" aria-hidden="true">
                ·
              </span>
              <span>Dibuat {formatDateTime(report.generatedAt)} WIB</span>
              <span className="text-ink-3" aria-hidden="true">
                ·
              </span>
              <span className="text-xs text-ink-3">Tautan halaman ini dapat dibagikan dengan periode yang sama.</span>
            </div>
          ) : null}
        </form>
      </Card>

      {loading ? (
        <div role="status" aria-label="Memuat laporan" className="flex flex-col gap-5">
          <span className="sr-only">Memuat laporan…</span>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="rounded-card border border-line bg-surface p-5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="mt-3 h-8 w-32" />
                <Skeleton className="mt-2 h-3 w-40" />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            {[0, 1].map((item) => (
              <div key={item} className="rounded-card border border-line bg-surface p-5">
                <Skeleton className="h-5 w-48" />
                <Skeleton className="mt-2 h-3 w-64" />
                <Skeleton className="mt-4 h-[260px] w-full" />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            {[0, 1].map((item) => (
              <div key={item} className="rounded-card border border-line bg-surface p-5">
                <Skeleton className="h-5 w-44" />
                <div className="mt-4 flex flex-col gap-3">
                  {[0, 1, 2, 3, 4].map((row) => (
                    <Skeleton key={row} className="h-10 w-full" />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : !report ? (
        <ErrorState
          title="Laporan belum dapat ditampilkan"
          description={error ?? 'Pilih periode laporan lalu tekan Terapkan untuk memuat data.'}
          action={
            <Button size="sm" onClick={() => applyPreset(30)}>
              Tampilkan 30 hari terakhir
            </Button>
          }
        />
      ) : (
        <>
          {/* Ringkasan utama */}
          <section aria-label="Ringkasan laporan" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Unit Terjual"
              value={
                <>
                  {formatNumber(report.summary.unitsSold)} <span className="text-md font-semibold text-ink-3">unit</span>
                </>
              }
              hint={`${report.summary.productsSold} barang terjual pada periode ini`}
              icon={<ShoppingBag className="h-5 w-5" />}
              tone="primary"
            />
            <StatCard
              label="Pendapatan Penjualan"
              value={<span title={formatCurrency(report.summary.revenue)}>{formatCurrency(report.summary.revenue, true)}</span>}
              hint={`Rata-rata ${formatCurrency(report.summary.revenue / Math.max(1, report.range.days), true)} per hari`}
              icon={<Wallet className="h-5 w-5" />}
              tone="accent"
            />
            <StatCard
              label="Barang Masuk"
              value={
                <>
                  {formatNumber(report.summary.stockIn)} <span className="text-md font-semibold text-ink-3">unit</span>
                </>
              }
              hint="Barang masuk, pesanan diterima, penyesuaian positif"
              icon={<ArrowDownToLine className="h-5 w-5" />}
              tone="success"
            />
            <StatCard
              label="Barang Keluar"
              value={
                <>
                  {formatNumber(report.summary.stockOut)} <span className="text-md font-semibold text-ink-3">unit</span>
                </>
              }
              hint="Penjualan, barang keluar, penyesuaian negatif"
              icon={<ArrowUpFromLine className="h-5 w-5" />}
              tone="warning"
            />
          </section>

          {/* Statistik sekunder */}
          <section aria-label="Statistik tambahan" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <div className="rounded-panel border border-line bg-surface px-4 py-3.5">
              <p className="text-xs font-semibold text-ink-2">Transaksi stok tercatat</p>
              <p className="mt-1 text-xl font-extrabold tracking-[-0.02em] text-ink tabular">{formatNumber(report.summary.transactionCount)}</p>
              <p className="mt-0.5 text-xs text-ink-3">semua jenis pergerakan stok</p>
            </div>
            <div className="rounded-panel border border-line bg-surface px-4 py-3.5">
              <p className="text-xs font-semibold text-ink-2">Kejadian stok habis</p>
              <p className={cn('mt-1 text-xl font-extrabold tracking-[-0.02em] tabular', report.summary.stockoutEvents > 0 ? 'text-danger' : 'text-success-700')}>
                {formatNumber(report.summary.stockoutEvents)}
              </p>
              <p className="mt-0.5 text-xs text-ink-3">{report.stockouts.length} barang pernah habis</p>
            </div>
            <div className="rounded-panel border border-line bg-surface px-4 py-3.5">
              <p className="text-xs font-semibold text-ink-2">Rata-rata penjualan harian</p>
              <p className="mt-1 text-xl font-extrabold tracking-[-0.02em] text-ink tabular">
                {formatDecimal(report.summary.unitsSold / Math.max(1, report.range.days), 1)}{' '}
                <span className="text-sm font-semibold text-ink-3">unit</span>
              </p>
              <p className="mt-0.5 text-xs text-ink-3">selama {report.range.days} hari</p>
            </div>
            <div className="rounded-panel border border-line bg-surface px-4 py-3.5">
              <p className="text-xs font-semibold text-ink-2">Selisih stok bersih</p>
              <p
                className={cn(
                  'mt-1 text-xl font-extrabold tracking-[-0.02em] tabular',
                  report.summary.stockIn - report.summary.stockOut >= 0 ? 'text-success-700' : 'text-warning-700'
                )}
              >
                {report.summary.stockIn - report.summary.stockOut > 0 ? '+' : ''}
                {formatNumber(report.summary.stockIn - report.summary.stockOut)}{' '}
                <span className="text-sm font-semibold text-ink-3">unit</span>
              </p>
              <p className="mt-0.5 text-xs text-ink-3">barang masuk − barang keluar</p>
            </div>
          </section>

          {/* Grafik */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <Card className="min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
                <div>
                  <h2 className="text-lg font-bold tracking-[-0.01em] text-ink">Tren Penjualan Harian</h2>
                  <p className="mt-0.5 text-sm text-ink-2">Unit terjual per hari pada periode terpilih</p>
                </div>
                <div className="text-right">
                  <p className="text-2xs font-semibold uppercase tracking-[0.08em] text-ink-3">Total</p>
                  <p className="text-lg font-extrabold tracking-[-0.02em] text-ink tabular">{formatNumber(report.summary.unitsSold)} unit</p>
                </div>
              </div>
              <div className="px-5 pb-5 pt-3">
                <div className="h-[260px] w-full sm:h-[280px]" role="img" aria-label="Grafik tren penjualan harian pada periode terpilih">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={report.dailySales} margin={{ top: 12, right: 8, left: -14, bottom: 0 }}>
                      <defs>
                        <linearGradient id="reportSalesFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#5745D9" stopOpacity={0.28} />
                          <stop offset="100%" stopColor="#5745D9" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E7E9F2" />
                      <XAxis
                        dataKey="label"
                        tickLine={false}
                        axisLine={false}
                        tick={{ fill: '#5C6280', fontSize: 11 }}
                        interval="preserveStartEnd"
                        minTickGap={32}
                        tickMargin={8}
                      />
                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        tick={{ fill: '#8B90A7', fontSize: 11 }}
                        allowDecimals={false}
                        width={46}
                        tickFormatter={(value) => formatCompact(Number(value))}
                      />
                      <Tooltip content={<SalesTooltip />} cursor={{ stroke: '#C9C2F5', strokeWidth: 1.5 }} />
                      <Area
                        type="monotone"
                        dataKey="units"
                        name="Unit terjual"
                        stroke="#5745D9"
                        strokeWidth={2.5}
                        fill="url(#reportSalesFill)"
                        dot={report.range.days <= 14 ? { r: 3, fill: '#5745D9', strokeWidth: 2, stroke: '#fff' } : false}
                        activeDot={{ r: 5, fill: '#5745D9', strokeWidth: 2, stroke: '#fff' }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-ink-3">
                  Arahkan kursor atau ketuk titik grafik untuk melihat unit terjual dan pendapatan harian.
                </p>
              </div>
            </Card>

            <Card className="min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
                <div>
                  <h2 className="text-lg font-bold tracking-[-0.01em] text-ink">Pergerakan Stok Harian</h2>
                  <p className="mt-0.5 text-sm text-ink-2">Total unit barang masuk dan keluar per hari</p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-ink-2">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
                    Masuk <span className="tabular text-ink">{formatNumber(report.summary.stockIn)}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-warning-bright" aria-hidden="true" />
                    Keluar <span className="tabular text-ink">{formatNumber(report.summary.stockOut)}</span>
                  </span>
                </div>
              </div>
              <div className="px-5 pb-5 pt-3">
                <div className="h-[260px] w-full sm:h-[280px]" role="img" aria-label="Grafik pergerakan stok masuk dan keluar per hari">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={report.stockMovement} margin={{ top: 12, right: 8, left: -14, bottom: 0 }} barGap={2}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E7E9F2" />
                      <XAxis
                        dataKey="label"
                        tickLine={false}
                        axisLine={false}
                        tick={{ fill: '#5C6280', fontSize: 11 }}
                        interval="preserveStartEnd"
                        minTickGap={32}
                        tickMargin={8}
                      />
                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        tick={{ fill: '#8B90A7', fontSize: 11 }}
                        allowDecimals={false}
                        width={46}
                        tickFormatter={(value) => formatCompact(Number(value))}
                      />
                      <Tooltip content={<MovementTooltip />} cursor={{ fill: 'rgba(87, 69, 217, 0.06)' }} />
                      <Bar dataKey="masuk" name="Masuk" fill="#147D58" radius={[4, 4, 0, 0]} maxBarSize={18} />
                      <Bar dataKey="keluar" name="Keluar" fill="#F5B93B" radius={[4, 4, 0, 0]} maxBarSize={18} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-ink-3">
                  Barang masuk mencakup pembelian, penerimaan pesanan, dan penyesuaian positif; barang keluar mencakup penjualan, barang keluar,
                  dan penyesuaian negatif.
                </p>
              </div>
            </Card>
          </div>

          {/* Produk terlaris & paling sedikit terjual */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <ProductRankingCard
              title="5 Produk Terlaris"
              description="Berdasarkan jumlah unit terjual pada periode terpilih"
              rows={report.topProducts}
              variant="top"
              emptyText="Belum ada data produk untuk diperingkatkan."
            />
            <ProductRankingCard
              title="5 Produk Paling Sedikit Terjual"
              description="Perlu perhatian promosi atau evaluasi stok"
              rows={report.bottomProducts}
              variant="bottom"
              emptyText="Belum ada data produk untuk diperingkatkan."
              footnote="Termasuk barang yang belum terjual sama sekali (0 unit) pada periode ini."
            />
          </div>

          {/* Barang sering habis */}
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-danger-soft text-danger" aria-hidden="true">
                  <PackageX className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-lg font-bold tracking-[-0.01em] text-ink">Barang Paling Sering Habis</h2>
                  <p className="mt-0.5 text-sm text-ink-2">Frekuensi kejadian stok habis yang tercatat pada periode terpilih</p>
                </div>
              </div>
              <Badge tone={report.summary.stockoutEvents > 0 ? 'danger' : 'success'} withDot>
                {report.summary.stockoutEvents > 0 ? `${report.summary.stockoutEvents} kejadian` : 'Tidak ada kejadian'}
              </Badge>
            </div>

            {report.stockouts.length === 0 ? (
              <EmptyState
                icon={<PackageX className="h-6 w-6" />}
                title="Tidak ada kejadian stok habis"
                description="Tidak ada barang yang tercatat habis pada periode ini. Kejadian stok habis otomatis tercatat saat stok barang mencapai 0."
                className="py-10"
              />
            ) : (
              <div className="mt-4 border-t border-line">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] border-collapse text-left">
                    <caption className="sr-only">Daftar barang yang mengalami stok habis pada periode terpilih</caption>
                    <thead>
                      <tr className="bg-inset/70 text-2xs uppercase tracking-[0.08em] text-ink-3">
                        <th scope="col" className="px-5 py-2.5 font-semibold">
                          Barang
                        </th>
                        <th scope="col" className="px-4 py-2.5 font-semibold">
                          Kategori
                        </th>
                        <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                          Frekuensi
                        </th>
                        <th scope="col" className="px-5 py-2.5 text-right font-semibold">
                          Terakhir terjadi
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {report.stockouts.map((row, index) => (
                        <tr key={row.productId} className="table-row-hover">
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-2.5">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-danger-soft text-2xs font-bold text-danger-700 tabular">
                                {index + 1}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-bold text-ink">{row.name}</p>
                                <p className="text-2xs text-ink-2">
                                  {row.sku} · {row.unit}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-sm text-ink-2">{row.categoryName}</td>
                          <td className="px-4 py-3 text-right">
                            <Badge tone="danger">{row.count}× habis</Badge>
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 text-right text-sm text-ink-2 tabular">{formatDateTime(row.lastOccurredAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </Card>

          {/* Riwayat transaksi */}
          <Card className="overflow-hidden">
            <div className="flex flex-col gap-3 px-5 pt-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary" aria-hidden="true">
                    <History className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="text-lg font-bold tracking-[-0.01em] text-ink">Riwayat Pergerakan Stok</h2>
                    <p className="mt-0.5 text-sm text-ink-2">
                      Stok masuk, keluar, penjualan, penyesuaian, dan penerimaan pesanan pada periode terpilih
                    </p>
                  </div>
                </div>
                <p className="text-sm text-ink-2">
                  <span className="font-semibold text-ink tabular">{formatNumber(filteredTxns.length)}</span> transaksi
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Saring riwayat transaksi berdasarkan jenis">
                {TXN_FILTERS.map((option) => {
                  const active = txnFilter === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => {
                        setTxnFilter(option.value);
                        setTxnPage(1);
                      }}
                      aria-pressed={active}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-pill border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
                        active
                          ? 'border-primary bg-primary text-white'
                          : 'border-line bg-white text-ink-2 hover:border-line-strong hover:bg-inset hover:text-ink'
                      )}
                    >
                      {option.label}
                      <span
                        className={cn(
                          'rounded-pill px-1.5 py-0.5 text-2xs font-bold leading-none tabular',
                          active ? 'bg-white/20 text-white' : 'bg-inset text-ink-2'
                        )}
                      >
                        {txnCounts[option.value]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {report.transactions.length === 0 ? (
              <EmptyState
                icon={<History className="h-6 w-6" />}
                title="Belum ada transaksi stok"
                description="Tidak ada pergerakan stok yang tercatat pada periode ini. Coba pilih rentang tanggal yang lebih panjang."
                className="py-10"
              />
            ) : filteredTxns.length === 0 ? (
              <EmptyState
                icon={<History className="h-6 w-6" />}
                title="Tidak ada transaksi untuk jenis ini"
                description="Pilih jenis transaksi lain atau tampilkan semua transaksi pada periode ini."
                action={
                  <Button variant="secondary" size="sm" onClick={() => setTxnFilter('ALL')}>
                    Tampilkan semua transaksi
                  </Button>
                }
                className="py-10"
              />
            ) : (
              <>
                <p className="mt-4 px-5 text-2xs text-ink-3 sm:hidden">Geser tabel ke samping untuk melihat semua kolom.</p>
                <div className="mt-3 overflow-x-auto border-t border-line">
                  <table className="w-full min-w-[920px] border-collapse text-left">
                    <caption className="sr-only">Riwayat pergerakan stok pada periode terpilih</caption>
                    <thead>
                      <tr className="bg-inset/70 text-2xs uppercase tracking-[0.08em] text-ink-3">
                        <th scope="col" className="px-5 py-2.5 font-semibold">
                          Waktu
                        </th>
                        <th scope="col" className="px-4 py-2.5 font-semibold">
                          Barang
                        </th>
                        <th scope="col" className="px-4 py-2.5 font-semibold">
                          Jenis
                        </th>
                        <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                          Jumlah
                        </th>
                        <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                          Stok sebelum → sesudah
                        </th>
                        <th scope="col" className="px-4 py-2.5 font-semibold">
                          Catatan &amp; referensi
                        </th>
                        <th scope="col" className="px-5 py-2.5 font-semibold">
                          Petugas
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {pagedTxns.map((txn) => (
                        <tr key={txn.id} className="table-row-hover align-top">
                          <td className="whitespace-nowrap px-5 py-3 text-sm text-ink-2 tabular">{formatDateTime(txn.createdAt)}</td>
                          <td className="px-4 py-3">
                            <p className="text-sm font-bold text-ink">{txn.productName}</p>
                            <p className="mt-0.5 text-2xs text-ink-2">
                              {txn.productSku} · {txn.unit}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <span
                              className={cn(
                                'inline-flex items-center whitespace-nowrap rounded-pill border px-2.5 py-0.5 text-xs font-semibold leading-5',
                                TRANSACTION_TYPE_TONE[txn.type]
                              )}
                            >
                              {txn.typeLabel}
                            </span>
                          </td>
                          <td className={cn('whitespace-nowrap px-4 py-3 text-right text-sm font-bold tabular', txn.quantity > 0 ? 'text-success-700' : 'text-ink')}>
                            {txn.quantity > 0 ? '+' : ''}
                            {formatNumber(txn.quantity)} {txn.unit}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-ink-2 tabular">
                            {formatNumber(txn.stockBefore)} <span className="text-ink-3">→</span>{' '}
                            <span className="font-semibold text-ink">{formatNumber(txn.stockAfter)}</span>
                          </td>
                          <td className="px-4 py-3">
                            <p className="max-w-[260px] text-sm leading-snug text-ink-2">{txn.note ?? '—'}</p>
                            {txn.reference ? <p className="mt-0.5 text-2xs font-semibold text-primary-700 tabular">Ref: {txn.reference}</p> : null}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 text-sm text-ink-2">{txn.userName ?? 'Sistem'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="border-t border-line bg-inset/40 px-4 py-3.5 sm:px-5">
                  <Pagination
                    page={safeTxnPage}
                    pageCount={txnPageCount}
                    total={filteredTxns.length}
                    pageSize={TXN_PAGE_SIZE}
                    onPageChange={setTxnPage}
                  />
                </div>
              </>
            )}
          </Card>

          <InfoNote tone="neutral" icon={<Info className="h-4 w-4" />}>
            <span className="font-semibold text-ink">Tentang laporan ini:</span> seluruh angka dihitung dari data contoh (simulasi) yang tersimpan
            di database, yaitu penjualan harian, pergerakan stok, dan kejadian stok habis. Tombol Unduh PDF dan Unduh Excel selalu mengikuti
            periode yang sedang ditampilkan. Laporan ini tidak memakai model AI generatif.
          </InfoNote>
        </>
      )}
    </div>
  );
}
