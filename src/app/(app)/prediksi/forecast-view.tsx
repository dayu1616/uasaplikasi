'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Boxes,
  Calculator,
  CalendarClock,
  ChevronRight,
  ClipboardList,
  Info,
  PackageCheck,
  Search,
  ShieldCheck,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { can, type Role } from '@/lib/roles';
import {
  cn,
  daysUntilDate,
  expiryLabel,
  formatCurrency,
  formatDateOnly,
  formatDecimal,
  formatNumber,
  formatPercent,
} from '@/lib/utils';
import type { ForecastPayload, ForecastResultDTO, ForecastUrgency } from '@/types/stoqo';
import { PageHeader, StatCard, EmptyState, InfoNote } from '@/components/ui/misc';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { UrgencyBadge } from '@/components/ui/badge';
import { buttonStyles } from '@/components/ui/button';

type Horizon = '7' | '14' | '30';
type ListFilter = 'ALL' | 'NEED' | 'CRITICAL';

const HORIZON_OPTIONS: { value: Horizon; label: string }[] = [
  { value: '7', label: '7 Hari' },
  { value: '14', label: '14 Hari' },
  { value: '30', label: '30 Hari' },
];

function demandFor(item: ForecastResultDTO, horizon: Horizon): number {
  if (horizon === '7') return item.predicted7;
  if (horizon === '14') return item.predicted14;
  return item.predicted30;
}

const HORIZON_HINT: Record<Horizon, string> = {
  '7': 'Kebutuhan jangka pendek untuk menjaga rak tetap terisi minggu ini, dengan mempertimbangkan musim belanja mingguan.',
  '14': 'Kebutuhan dua minggu ke depan untuk menyiapkan jadwal pengiriman dan menghindari rak kosong di tengah periode.',
  '30': 'Kebutuhan satu bulan ke depan dipakai sebagai dasar perhitungan jumlah pesanan bersama stok pengaman.',
};

const URGENCY_REASON: Record<ForecastUrgency, string> = {
  KRITIS: 'Stok habis atau akan habis sebelum supplier selesai mengirim, jadi pesanan perlu diprioritaskan.',
  TINGGI: 'Stok berisiko habis dalam waktu dekat, sebelum pesanan berikutnya sempat dikirim supplier.',
  SEDANG: 'Kebutuhan 30 hari ditambah stok pengaman melebihi stok saat ini, jadi stok perlu diisi ulang.',
  AMAN: 'Stok diperkirakan masih cukup.',
};

const URGENCY_DOT: Record<ForecastUrgency, string> = {
  KRITIS: 'bg-danger',
  TINGGI: 'bg-warning-bright',
  SEDANG: 'bg-accent',
  AMAN: 'bg-success',
};

function ForecastTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ dataKey?: string | number; value?: number | string | null; payload?: ForecastResultDTO['chart'][number] }>;
  label?: string | number;
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload;
  if (!point) return null;
  const actual = payload.find((entry) => entry.dataKey === 'actual')?.value;
  const forecast = payload.find((entry) => entry.dataKey === 'forecast')?.value;
  return (
    <div className="rounded-panel border border-line bg-white px-3.5 py-2.5 shadow-popover">
      <p className="text-xs font-semibold text-ink-3">{point.date}</p>
      {actual !== null && actual !== undefined ? (
        <p className="mt-1 flex items-center gap-2 text-sm font-bold text-ink tabular">
          <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
          Aktual: {formatDecimal(Number(actual), 1)} unit
        </p>
      ) : null}
      {forecast !== null && forecast !== undefined ? (
        <p className="mt-1 flex items-center gap-2 text-sm font-bold text-accent tabular">
          <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
          Proyeksi: {formatDecimal(Number(forecast), 1)} unit
        </p>
      ) : null}
    </div>
  );
}

function stockoutText(item: ForecastResultDTO): string {
  if (item.daysToStockout === null) return '> 180 hari';
  if (item.daysToStockout === 0) return 'Sudah habis';
  return `${item.daysToStockout} hari lagi`;
}

export function ForecastView({
  payload,
  role,
  initialProductId,
}: {
  payload: ForecastPayload;
  role: Role;
  initialProductId: string | null;
}) {
  const { items, summary, settings } = payload;
  const canCreateOrder = can(role, 'orders.create');
  const canViewOrders = can(role, 'orders.view');

  const [search, setSearch] = useState('');
  const [listFilter, setListFilter] = useState<ListFilter>('ALL');
  const [horizon, setHorizon] = useState<Horizon>('30');
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (initialProductId && items.some((item) => item.productId === initialProductId)) return initialProductId;
    return items[0]?.productId ?? null;
  });

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter((item) => {
      if (query && !`${item.name} ${item.sku} ${item.categoryName} ${item.supplierName}`.toLowerCase().includes(query)) return false;
      if (listFilter === 'NEED' && item.recommendedQty <= 0) return false;
      if (listFilter === 'CRITICAL' && item.urgency !== 'KRITIS') return false;
      return true;
    });
  }, [items, search, listFilter]);

  useEffect(() => {
    if (filtered.length === 0) return;
    if (!selectedId || !filtered.some((item) => item.productId === selectedId)) {
      setSelectedId(filtered[0].productId);
    }
  }, [filtered, selectedId]);

  const selected = useMemo(() => {
    const fromFiltered = filtered.find((item) => item.productId === selectedId);
    if (fromFiltered) return fromFiltered;
    return items.find((item) => item.productId === selectedId) ?? null;
  }, [filtered, items, selectedId]);

  const needCount = summary.needOrderCount;
  const selectedDaysToExpiry = selected ? daysUntilDate(selected.expiryDate) : null;
  const horizonNeed = selected ? demandFor(selected, horizon) : 0;
  const orderReasons =
    selected && selected.recommendedQty > 0
      ? [
          `Stok saat ini ${formatNumber(selected.currentStock)} ${selected.unit}, ${
            selected.daysToStockout === 0
              ? 'sudah habis'
              : selected.daysToStockout === null
                ? 'diperkirakan masih cukup lebih dari 180 hari'
                : `diperkirakan habis dalam ${selected.daysToStockout} hari`
          }. Waktu kirim supplier ${selected.leadTimeDays} hari.`,
          `Kebutuhan 30 hari ${formatNumber(selected.predicted30)} ${selected.unit} ditambah stok pengaman ${formatNumber(selected.safetyStock)} ${selected.unit} = ${formatNumber(selected.predicted30 + selected.safetyStock)} ${selected.unit}, lebih besar dari stok saat ini.`,
          URGENCY_REASON[selected.urgency],
        ]
      : [];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={
          <>
            <Calculator className="h-4 w-4" aria-hidden="true" />
            Perencanaan persediaan · metode statistik
          </>
        }
        title="Prediksi Stok"
        description="Perkiraan kebutuhan barang 7, 14, dan 30 hari ke depan dihitung dari riwayat penjualan, tren, musim belanja mingguan, stok saat ini, dan waktu kirim supplier."
        actions={
          canViewOrders ? (
            <Link href="/pemesanan?tab=rekomendasi" className={buttonStyles({ variant: 'secondary' })}>
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              Buka Pemesanan
            </Link>
          ) : null
        }
      />

      <section aria-label="Ringkasan prediksi" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Produk Dianalisis"
          value={formatNumber(summary.totalProducts)}
          hint={`Proyeksi 14 hari: ${formatNumber(summary.predicted14Total)} unit · 30 hari: ${formatNumber(summary.predicted30Total)} unit`}
          icon={<Boxes className="h-5 w-5" />}
          tone="primary"
        />
        <StatCard
          label="Perlu Dipesan"
          value={formatNumber(needCount)}
          hint={`Proyeksi 7 hari: ${formatNumber(summary.predicted7Total)} unit`}
          icon={<ClipboardList className="h-5 w-5" />}
          tone={needCount > 0 ? 'warning' : 'success'}
        />
        <StatCard
          label="Kondisi Kritis"
          value={formatNumber(summary.criticalCount)}
          hint="Stok habis atau habis sebelum supplier mengirim"
          icon={<AlertTriangle className="h-5 w-5" />}
          tone={summary.criticalCount > 0 ? 'danger' : 'success'}
        />
        <StatCard
          label="Rata-rata Keyakinan"
          value={formatPercent(summary.avgConfidence)}
          hint="Berdasarkan keragaman & kelengkapan data penjualan"
          icon={<ShieldCheck className="h-5 w-5" />}
          tone="accent"
          footer={
            <div className="h-1.5 overflow-hidden rounded-full bg-inset" aria-hidden="true">
              <div className="h-full rounded-full bg-gradient-to-r from-accent to-primary" style={{ width: `${summary.avgConfidence}%` }} />
            </div>
          }
        />
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
        {/* Daftar barang */}
        <Card className="flex min-w-0 flex-col xl:sticky xl:top-5 xl:self-start">
          <CardHeader title="Pilih Barang" description={`${items.length} barang dianalisis, diurutkan dari yang paling mendesak`} />
          <CardBody className="flex flex-col gap-3 pb-3 pt-4">
            <div className="relative">
              <label htmlFor="forecast-search" className="sr-only">
                Cari barang
              </label>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
              <input
                id="forecast-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama, SKU, atau kategori…"
                className="field-input pl-10"
              />
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter daftar prediksi">
              {(
                [
                  { value: 'ALL', label: `Semua (${items.length})` },
                  { value: 'NEED', label: `Perlu pesan (${needCount})` },
                  { value: 'CRITICAL', label: `Kritis (${summary.criticalCount})` },
                ] as { value: ListFilter; label: string }[]
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setListFilter(option.value)}
                  aria-pressed={listFilter === option.value}
                  className={cn(
                    'rounded-pill border px-2.5 py-1 text-xs font-semibold transition-colors',
                    listFilter === option.value
                      ? 'border-primary bg-primary text-white'
                      : 'border-line bg-white text-ink-2 hover:border-line-strong hover:bg-inset'
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </CardBody>
          <div className="max-h-[420px] overflow-y-auto border-t border-line xl:max-h-[560px]">
            {filtered.length === 0 ? (
              <EmptyState
                icon={<Search className="h-6 w-6" />}
                title="Tidak ada barang"
                description="Tidak ada barang yang cocok dengan pencarian atau filter."
                className="py-8"
              />
            ) : (
              <ul className="divide-y divide-line">
                {filtered.map((item) => {
                  const active = selected?.productId === item.productId;
                  return (
                    <li key={item.productId}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(item.productId)}
                        aria-pressed={active}
                        className={cn(
                          'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40',
                          active ? 'bg-primary-50' : 'bg-white hover:bg-inset'
                        )}
                      >
                        <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', URGENCY_DOT[item.urgency])} aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-start justify-between gap-2">
                            <span className={cn('truncate text-sm', active ? 'font-bold text-primary-700' : 'font-bold text-ink')}>
                              {item.name}
                            </span>
                            <ChevronRight className={cn('mt-0.5 h-4 w-4 shrink-0', active ? 'text-primary' : 'text-ink-3')} aria-hidden="true" />
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-ink-2">
                            {item.sku} · {item.categoryName}
                          </span>
                          <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                            <span className="text-ink-2">
                              Stok <span className="font-semibold text-ink tabular">{formatNumber(item.currentStock)}</span> {item.unit}
                            </span>
                            {item.recommendedQty > 0 ? (
                              <span className="rounded-pill bg-primary-100 px-1.5 py-0.5 text-2xs font-bold text-primary-700">
                                Saran {formatNumber(item.recommendedQty)} {item.unit}
                              </span>
                            ) : (
                              <span className="rounded-pill bg-success-soft px-1.5 py-0.5 text-2xs font-bold text-success-700">Cukup</span>
                            )}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>

        {/* Detail prediksi */}
        {selected ? (
          <div className="flex min-w-0 flex-col gap-5">
            <Card>
              <div className="flex flex-col gap-4 p-5 pb-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-extrabold tracking-[-0.02em] text-ink">{selected.name}</h2>
                      <UrgencyBadge urgency={selected.urgency} label={`Urgensi ${selected.urgencyLabel}`} />
                    </div>
                    <p className="mt-1 text-sm text-ink-2">
                      {selected.sku} · {selected.categoryName} · {selected.supplierName} (kirim {selected.leadTimeDays} hari) ·{' '}
                      {formatCurrency(selected.price)}/{selected.unit}
                    </p>
                  </div>
                  <Link href={`/barang?produk=${selected.productId}`} className={buttonStyles({ variant: 'secondary', size: 'sm' })}>
                    Detail barang
                  </Link>
                </div>

                {selected.expiryDate ? (
                  <p
                    className={cn(
                      'inline-flex w-fit items-center gap-1.5 rounded-pill border px-2.5 py-1 text-xs font-semibold',
                      selectedDaysToExpiry !== null && selectedDaysToExpiry < 0
                        ? 'border-danger-line bg-danger-soft text-danger-700'
                        : selectedDaysToExpiry !== null && selectedDaysToExpiry <= settings.expiryWarningDays
                          ? 'border-warning-line bg-warning-soft text-warning-700'
                          : 'border-line bg-inset text-ink-2'
                    )}
                  >
                    <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                    Kedaluwarsa {formatDateOnly(selected.expiryDate)}
                    {selectedDaysToExpiry !== null
                      ? ` · ${selectedDaysToExpiry < 0 ? `sudah lewat ${Math.abs(selectedDaysToExpiry)} hari` : selectedDaysToExpiry === 0 ? 'hari ini' : `${selectedDaysToExpiry} hari lagi`}`
                      : ''}
                  </p>
                ) : null}

                <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                  <div className="rounded-panel border border-line bg-inset/70 px-3.5 py-3">
                    <p className="text-xs font-semibold text-ink-2">Stok saat ini</p>
                    <p className="mt-1 text-xl font-extrabold tracking-[-0.02em] text-ink tabular">
                      {formatNumber(selected.currentStock)} <span className="text-xs font-semibold text-ink-3">{selected.unit}</span>
                    </p>
                    <p className="mt-0.5 text-2xs text-ink-3 tabular">
                      Min {formatNumber(selected.minStock)} · Maks {formatNumber(selected.maxStock)}
                    </p>
                  </div>
                  <div className="rounded-panel border border-line bg-inset/70 px-3.5 py-3">
                    <p className="text-xs font-semibold text-ink-2">Rata-rata penjualan</p>
                    <p className="mt-1 text-xl font-extrabold tracking-[-0.02em] text-ink tabular">
                      {formatDecimal(selected.avgDaily, 1)} <span className="text-xs font-semibold text-ink-3">{selected.unit}/hari</span>
                    </p>
                    <p className="mt-0.5 text-2xs text-ink-3 tabular">
                      7 hari {formatDecimal(selected.avg7, 1)} · 30 hari {formatDecimal(selected.avg30, 1)}/{selected.unit}
                    </p>
                  </div>
                  {(
                    [
                      { horizon: '7', label: 'Kebutuhan 7 hari', value: selected.predicted7 },
                      { horizon: '14', label: 'Kebutuhan 14 hari', value: selected.predicted14 },
                      { horizon: '30', label: 'Kebutuhan 30 hari', value: selected.predicted30 },
                    ] as { horizon: Horizon; label: string; value: number }[]
                  ).map((item) => (
                    <div
                      key={item.horizon}
                      className={cn(
                        'rounded-panel border px-3.5 py-3',
                        horizon === item.horizon ? 'border-primary-100 bg-primary-50/60' : 'border-line bg-white'
                      )}
                    >
                      <p className="flex items-center justify-between gap-2 text-xs font-semibold text-ink-2">
                        {item.label}
                        {horizon === item.horizon ? (
                          <span className="rounded-pill bg-primary px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">Dipilih</span>
                        ) : null}
                      </p>
                      <p
                        className={cn(
                          'mt-1 text-xl font-extrabold tracking-[-0.02em] tabular',
                          item.horizon === '7' ? 'text-accent' : 'text-primary-700'
                        )}
                      >
                        {formatNumber(item.value)} <span className="text-xs font-semibold text-ink-3">{selected.unit}</span>
                      </p>
                      <p className="mt-0.5 text-2xs text-ink-3">
                        Proyeksi {item.horizon === '7' ? 'seminggu' : item.horizon === '14' ? 'dua minggu' : 'sebulan'} ke depan
                      </p>
                    </div>
                  ))}
                  <div className="rounded-panel border border-line bg-white px-3.5 py-3">
                    <p className="text-xs font-semibold text-ink-2">Perkiraan stok habis</p>
                    <p
                      className={cn(
                        'mt-1 text-xl font-extrabold tracking-[-0.02em] tabular',
                        selected.daysToStockout !== null && selected.daysToStockout <= selected.leadTimeDays ? 'text-danger' : 'text-ink'
                      )}
                    >
                      {stockoutText(selected)}
                    </p>
                    <p className="mt-0.5 text-2xs text-ink-3">
                      {selected.stockoutDate ? `Sekitar ${formatDateOnly(selected.stockoutDate)}` : 'Dengan laju permintaan saat ini'}
                    </p>
                  </div>
                </div>
              </div>
            </Card>

            <Card className="min-w-0">
              <CardHeader
                title="Grafik Penjualan & Proyeksi"
                  description="30 hari terakhir (aktual) dan 30 hari ke depan (proyeksi statistik)"
                  action={
                    <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-ink-2">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-4 rounded-full bg-primary" aria-hidden="true" />
                        Aktual
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-0.5 w-4 rounded-full border-t-2 border-dashed border-accent" aria-hidden="true" />
                        Proyeksi
                      </span>
                    </div>
                  }
                />
                <CardBody className="pt-3">
                  <div className="h-[320px] w-full sm:h-[360px]" role="img" aria-label={`Grafik aktual dan proyeksi penjualan ${selected.name}`}>
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={selected.chart} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                        <defs>
                          <linearGradient id="forecastActualFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#5745D9" stopOpacity={0.22} />
                            <stop offset="100%" stopColor="#5745D9" stopOpacity={0.01} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E7E9F2" />
                        <XAxis
                          dataKey="label"
                          tickLine={false}
                          axisLine={false}
                          tick={{ fill: '#5C6280', fontSize: 11 }}
                          interval={8}
                          dy={8}
                          minTickGap={8}
                        />
                        <YAxis tickLine={false} axisLine={false} tick={{ fill: '#8B90A7', fontSize: 11 }} allowDecimals={false} width={44} />
                        <Tooltip content={<ForecastTooltip />} cursor={{ stroke: '#C9C2F5', strokeWidth: 1.5 }} />
                        <Area
                          type="monotone"
                          dataKey="actual"
                          name="Aktual"
                          stroke="#5745D9"
                          strokeWidth={2.5}
                          fill="url(#forecastActualFill)"
                          connectNulls={false}
                          dot={false}
                          activeDot={{ r: 4, fill: '#5745D9', stroke: '#fff', strokeWidth: 2 }}
                        />
                        <Line
                          type="monotone"
                          dataKey="forecast"
                          name="Proyeksi"
                          stroke="#2563EB"
                          strokeWidth={2.5}
                          strokeDasharray="6 5"
                          connectNulls={false}
                          dot={false}
                          activeDot={{ r: 4, fill: '#2563EB', stroke: '#fff', strokeWidth: 2 }}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-ink-3">
                    Titik terakhir data historis menjadi jembatan antara garis aktual dan awal garis proyeksi. Nilai proyeksi harian dibulatkan ke 0,1 unit.
                  </p>
                </CardBody>
              </Card>

              <Card className="min-w-0">
                <CardHeader
                  title="Rekomendasi Pesanan"
                  description="Sesuai horizon yang dipilih"
                  action={
                    <div className="grid grid-cols-3 gap-1 rounded-panel border border-line bg-inset p-1" role="group" aria-label="Pilih horizon prediksi">
                      {HORIZON_OPTIONS.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => setHorizon(option.value)}
                          aria-pressed={horizon === option.value}
                          className={cn(
                            'rounded-[8px] px-3 py-1.5 text-sm font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
                            horizon === option.value ? 'bg-white text-primary-700 shadow-[0_1px_3px_rgba(20,23,58,0.12)]' : 'text-ink-2 hover:text-ink'
                          )}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  }
                />
                <CardBody className="flex flex-col gap-4 pt-4">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="flex flex-col rounded-panel border border-primary-100 bg-gradient-to-br from-primary-50 via-white to-accent-50/60 p-4">
                      <p className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-3">
                        Proyeksi kebutuhan {horizon} hari ke depan
                      </p>
                      <p className="mt-1 text-3xl font-extrabold tracking-[-0.03em] text-ink tabular">
                        {formatNumber(horizonNeed)} <span className="text-base font-semibold text-ink-2">{selected.unit}</span>
                      </p>
                      <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{HORIZON_HINT[horizon]}</p>
                    </div>

                    <div className="flex flex-col gap-3 rounded-panel border border-line px-4 py-4">
                      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                        <div>
                          <p className="text-xs font-semibold text-ink-2">Saran jumlah pesan</p>
                          <p className="mt-0.5 text-2xl font-extrabold tracking-[-0.02em] text-primary-700 tabular">
                            {formatNumber(selected.recommendedQty)} <span className="text-sm font-semibold text-ink-2">{selected.unit}</span>
                          </p>
                        </div>
                        <div className="text-left sm:text-right">
                          <p className="text-xs font-semibold text-ink-2">Perkiraan nilai</p>
                          <p className="mt-0.5 text-sm font-bold text-ink tabular">{formatCurrency(selected.recommendedQty * selected.price)}</p>
                        </div>
                      </div>
                      <p className="text-2xs leading-relaxed text-ink-3">
                        Saran jumlah pesan selalu dihitung dari kebutuhan 30 hari + stok pengaman − stok saat ini, lalu disesuaikan dengan batas minimum.
                      </p>
                      <div className="mt-auto grid grid-cols-2 gap-3 border-t border-line pt-3 text-sm">
                        <div>
                          <p className="text-xs text-ink-3">Supplier</p>
                          <p className="mt-0.5 font-semibold text-ink">{selected.supplierName}</p>
                        </div>
                        <div>
                          <p className="text-xs text-ink-3">Waktu kirim</p>
                          <p className="mt-0.5 font-semibold text-ink">{selected.leadTimeDays} hari</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {orderReasons.length > 0 ? (
                    <div className="rounded-panel border border-line bg-inset/60 px-4 py-3">
                      <p className="text-xs font-bold uppercase tracking-[0.1em] text-ink-3">Alasan perlu dipesan</p>
                      <ul className="mt-2 list-disc pl-4 text-sm leading-relaxed text-ink-2 marker:text-primary sm:columns-2 sm:gap-x-6">
                        {orderReasons.map((reason) => (
                          <li key={reason} className="mb-1.5 break-inside-avoid last:mb-0">
                            {reason}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {selected.recommendedQty > 0 ? (
                    <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-xs leading-relaxed text-ink-3 sm:max-w-md">
                        {canCreateOrder
                          ? 'Jumlah dapat disesuaikan saat membuat pesanan. Pesanan baru perlu disetujui Manajer Toko sebelum dikirim supplier.'
                          : 'Pesanan dibuat oleh Tim Pengadaan atau Admin Sistem, lalu disetujui Manajer Toko.'}
                      </p>
                      {canCreateOrder ? (
                        <Link
                          href={`/pemesanan?tab=rekomendasi&produk=${selected.productId}`}
                          className={buttonStyles({ size: 'md', className: 'w-full shrink-0 sm:w-auto' })}
                        >
                          <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                          Buat Pesanan dari Rekomendasi
                        </Link>
                      ) : canViewOrders ? (
                        <Link
                          href={`/pemesanan?tab=rekomendasi&produk=${selected.productId}`}
                          className={buttonStyles({ variant: 'soft', size: 'md', className: 'w-full shrink-0 sm:w-auto' })}
                        >
                          <ClipboardList className="h-4 w-4" aria-hidden="true" />
                          Lihat di Halaman Pemesanan
                        </Link>
                      ) : null}
                    </div>
                  ) : (
                    <div className="flex items-start gap-2.5 rounded-panel border border-success-line bg-success-soft px-3.5 py-3 text-sm text-success-700">
                      <PackageCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <p className="leading-relaxed">
                        Stok diperkirakan masih cukup untuk 30 hari ke depan. Belum perlu membuat pesanan baru.
                      </p>
                    </div>
                  )}
                </CardBody>
              </Card>

            <div className="mx-auto w-full max-w-3xl">
              <Card>
                <CardHeader title="Catatan & Asumsi" description="Transparansi metode prediksi" />
                <CardBody className="flex flex-col gap-3 pt-4 text-sm leading-relaxed text-ink-2">
                  <div className="flex items-start gap-2.5">
                    <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <p>
                      <span className="font-semibold text-ink">Riwayat penjualan 60 hari.</span> Rata-rata harian menggabungkan 65% rata-rata 30
                      hari dan 35% rata-rata 7 hari, lalu disesuaikan tren serta pola hari dalam minggu dari 56 hari terakhir.
                    </p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                    <p>
                      <span className="font-semibold text-ink">Stok pengaman.</span> Dihitung dari keragaman penjualan (tingkat layanan 95%) dan
                      waktu kirim {selected.leadTimeDays} hari, ditambah buffer sistem {settings.safetyStockBufferPercent}%.
                    </p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                    <p>
                      <span className="font-semibold text-ink">Rekomendasi pesan.</span> Kebutuhan 30 hari + stok pengaman − stok saat ini, dengan
                      batas bawah kekurangan terhadap stok minimum. Bila stok sudah cukup, saran bernilai 0.
                    </p>
                  </div>
                  {selected.expiryDate ? (
                    <div className="flex items-start gap-2.5">
                      <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                      <p>
                        <span className="font-semibold text-ink">Kedaluwarsa {formatDateOnly(selected.expiryDate)}</span> (
                        {expiryLabel(selectedDaysToExpiry)}). Perhatikan sisa masa simpan sebelum memesan jumlah besar.
                      </p>
                    </div>
                  ) : null}
                </CardBody>
              </Card>
            </div>

            <InfoNote tone="neutral" icon={<Info className="h-4 w-4" />}>
              <span className="font-semibold text-ink">Tentang prediksi ini:</span> Stoqo memakai perhitungan statistik deterministik, bukan model
              AI generatif. Hasil bergantung pada kualitas data penjualan; seluruh data penjualan dan stok di aplikasi ini adalah data contoh
              (simulasi) yang tersimpan di database.
            </InfoNote>
          </div>
        ) : (
          <Card>
            <EmptyState
              icon={<Calculator className="h-6 w-6" />}
              title="Belum ada barang untuk diprediksi"
              description="Tambahkan barang dan catat penjualan terlebih dahulu. Prediksi akan muncul setelah data tersedia."
            />
          </Card>
        )}
      </div>
    </div>
  );
}
