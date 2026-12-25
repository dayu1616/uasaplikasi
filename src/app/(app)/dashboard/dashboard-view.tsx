'use client';

import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  ArrowUpRight,
  Bell,
  Banknote,
  Boxes,
  CalendarClock,
  Calculator,
  CheckCircle2,
  ChevronRight,
  CircleCheck,
  ClipboardCheck,
  Clock,
  Info,
  PackageCheck,
  Plus,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  TriangleAlert,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { can, ROLE_META, type Role } from '@/lib/roles';
import { resolveNotificationLink } from '@/lib/notification-links';
import {
  cn,
  formatCurrency,
  formatDateOnly,
  formatNumber,
  formatPercent,
  formatRelativeTime,
  formatSignedNumber,
  formatSignedPercent,
  expiryLabel,
} from '@/lib/utils';
import type { DashboardData, NotificationSeverity, ProductTransactionDTO } from '@/types/stoqo';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Badge, StockStatusBadge, UrgencyBadge } from '@/components/ui/badge';
import { buttonStyles } from '@/components/ui/button';
import { EmptyState, StatCard } from '@/components/ui/misc';
import { CarrefourMark } from '@/components/brand';

const SEVERITY_STYLE: Record<NotificationSeverity, { wrap: string; Icon: typeof Info; label: string }> = {
  CRITICAL: { wrap: 'bg-danger-soft text-danger', Icon: AlertCircle, label: 'Kritis' },
  WARNING: { wrap: 'bg-warning-soft text-warning', Icon: AlertTriangle, label: 'Peringatan' },
  SUCCESS: { wrap: 'bg-success-soft text-success', Icon: CheckCircle2, label: 'Sukses' },
  INFO: { wrap: 'bg-accent-50 text-accent', Icon: Info, label: 'Info' },
};

const TXN_STYLE: Record<ProductTransactionDTO['type'], { wrap: string; Icon: typeof Info }> = {
  IN: { wrap: 'bg-success-soft text-success', Icon: ArrowDownToLine },
  RECEIPT: { wrap: 'bg-success-soft text-success', Icon: PackageCheck },
  OUT: { wrap: 'bg-warning-soft text-warning', Icon: ArrowUpFromLine },
  SALE: { wrap: 'bg-accent-50 text-accent', Icon: ShoppingBag },
  ADJUSTMENT: { wrap: 'bg-inset text-ink-2', Icon: SlidersHorizontal },
};

const HERO_PRIMARY =
  'inline-flex h-10 items-center justify-center gap-2 rounded-control bg-white px-4 text-base font-bold text-ink shadow-[0_12px_26px_-14px_rgba(0,0,0,0.55)] transition-all duration-150 hover:-translate-y-0.5 hover:bg-white/90 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-white/45';
const HERO_SECONDARY =
  'inline-flex h-10 items-center justify-center gap-2 rounded-control border border-white/25 bg-white/10 px-4 text-base font-semibold text-white backdrop-blur-sm transition-all duration-150 hover:-translate-y-0.5 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-white/45';

function greetingFromHour(hour: number): string {
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 19) return 'Selamat sore';
  return 'Selamat malam';
}

function SalesTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload?: DashboardData['sales7'][number] }>;
  label?: string | number;
}) {
  if (!active || !payload?.length || !payload[0]?.payload) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-panel border border-line bg-white px-3.5 py-2.5 shadow-popover">
      <p className="text-xs font-semibold text-ink-3">
        {formatDateOnly(point.date, { weekday: 'long', day: 'numeric', month: 'long' })}
      </p>
      <p className="mt-1 text-base font-bold text-ink tabular">{formatNumber(point.units)} unit terjual</p>
      <p className="text-xs text-ink-2 tabular">Pendapatan {formatCurrency(point.revenue)}</p>
    </div>
  );
}

export function DashboardView({ data, user }: { data: DashboardData; user: { name: string; role: Role } }) {
  const role = user.role;
  const meta = ROLE_META[role];
  const { kpis } = data;
  const canForecast = can(role, 'forecast.view');
  const canCreateOrder = can(role, 'orders.create');
  const canViewReports = can(role, 'reports.view');
  const canViewOrders = can(role, 'orders.view');
  /** Tujuan klik kartu penjualan/nilai persediaan: laporan bila boleh, selain itu Data Barang. */
  const reportHref = canViewReports ? '/laporan' : '/barang';
  /** Tujuan klik kartu pesanan: daftar pesanan bila boleh, selain itu notifikasi. */
  const ordersHref = canViewOrders ? '/pemesanan?tab=pesanan' : '/notifikasi';
  const SECONDARY_CARD =
    'group flex items-center gap-3.5 rounded-panel border border-line bg-surface px-4 py-3.5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-popover focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/25';

  const generatedDate = new Date(data.generatedAt);
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Jakarta' }).format(generatedDate)
  );
  const dateLabel = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(generatedDate);

  const throughLabel = formatDateOnly(data.salesThrough, { day: 'numeric', month: 'short', year: 'numeric' });
  const change = data.sales7ChangePercent;
  const changeTone = change === null ? 'neutral' : change >= 0 ? 'success' : 'danger';
  const maxCategoryQty = Math.max(1, ...data.categoryBreakdown.map((item) => item.quantity));
  const expiryWatchCount = kpis.nearExpiryCount + kpis.expiredCount;
  const safeShare = kpis.totalProducts > 0 ? (kpis.safeCount / kpis.totalProducts) * 100 : 0;

  const forecast = canForecast ? data.forecast : null;

  /* ------------------------------ Aksi utama peran ----------------------------- */
  const heroActions = (
    <>
      {role === 'WAREHOUSE' ? (
        <>
          <Link href="/barang?tambah=1" className={HERO_PRIMARY}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah Barang
          </Link>
          <Link href="/barang" className={HERO_SECONDARY}>
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            Catat Pergerakan Stok
          </Link>
        </>
      ) : null}
      {role === 'PURCHASING' ? (
        <>
          <Link href="/pemesanan?tab=rekomendasi" className={HERO_PRIMARY}>
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            Tindak Lanjuti Rekomendasi
          </Link>
          <Link href="/prediksi" className={HERO_SECONDARY}>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Lihat Prediksi
          </Link>
        </>
      ) : null}
      {role === 'MANAGER' ? (
        <>
          <Link href="/pemesanan?tab=pesanan" className={HERO_PRIMARY}>
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            Tinjau Persetujuan
          </Link>
          <Link href="/laporan" className={HERO_SECONDARY}>
            <Calculator className="h-4 w-4" aria-hidden="true" />
            Lihat Laporan
          </Link>
        </>
      ) : null}
      {role === 'ADMIN' ? (
        <>
          <Link href="/pemesanan?tab=pesanan" className={HERO_PRIMARY}>
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            Kelola Operasional
          </Link>
          <Link href="/pengguna" className={HERO_SECONDARY}>
            <Users className="h-4 w-4" aria-hidden="true" />
            Kelola Pengguna
          </Link>
        </>
      ) : null}
    </>
  );

  return (
    <div className="flex flex-col gap-5">
      {/* ------------------------------ Hero peran ------------------------------ */}
      <section
        aria-label={`Ringkasan peran ${meta.label}`}
        className={cn(
          'relative overflow-hidden rounded-[24px] bg-gradient-to-br p-5 text-white shadow-hero sm:p-7',
          meta.heroGradient
        )}
      >
        <div className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full bg-white/10 blur-2xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-36 left-1/3 h-72 w-72 rounded-full bg-white/[0.07] blur-2xl" aria-hidden="true" />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.08]"
          style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '22px 22px' }}
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-6">
          <div className="flex min-w-0 max-w-2xl flex-col">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 rounded-pill bg-white/15 px-3 py-1 backdrop-blur-sm">
                <CarrefourMark className="h-3.5 w-3.5" />
                {dateLabel}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-pill border border-white/20 bg-white/10 px-3 py-1 backdrop-blur-sm">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {meta.label}
              </span>
            </div>
            <p className="mt-5 text-2xs font-bold uppercase tracking-[0.18em] text-white/65">{meta.heroTagline}</p>
            <h1 className="mt-1 text-[1.8rem] font-extrabold leading-tight tracking-[-0.03em] sm:text-4xl">
              {greetingFromHour(Number.isFinite(hour) ? hour : 9)}, {user.name.split(' ')[0]}
            </h1>
            <p className="mt-2 max-w-xl text-md leading-relaxed text-white/80">{meta.homeHint}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">{heroActions}</div>
        </div>
      </section>

      {/* KPI utama: kondisi persediaan */}
      <section aria-label="Ringkasan persediaan" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          href="/barang"
          label="Total Stok"
          value={
            <>
              {formatNumber(kpis.totalStock)} <span className="text-md font-semibold text-ink-3">unit</span>
            </>
          }
          hint={`${kpis.totalProducts} SKU terdaftar · nilai ${formatCurrency(kpis.stockValue, true)}`}
          icon={<Boxes className="h-5 w-5" />}
          tone="primary"
        />
        <StatCard
          href="/barang?status=MENIPIS"
          label="Hampir Habis"
          value={formatNumber(kpis.lowStockCount)}
          hint={
            <span>
              <span className="font-semibold text-ink">{kpis.outOfStockCount} barang habis</span> · {kpis.almostOutCount} di bawah minimum
            </span>
          }
          icon={<AlertTriangle className="h-5 w-5" />}
          tone={kpis.lowStockCount > 0 ? 'warning' : 'success'}
        />
        <StatCard
          href="/barang?status=KEDALUWARSA_SEMUA"
          label="Mendekati Kedaluwarsa"
          value={formatNumber(expiryWatchCount)}
          hint={
            <span>
              <span className="font-semibold text-ink">{kpis.expiredCount} kedaluwarsa</span> · {kpis.nearExpiryCount} mendekati
            </span>
          }
          icon={<CalendarClock className="h-5 w-5" />}
          tone={kpis.expiredCount > 0 ? 'danger' : kpis.nearExpiryCount > 0 ? 'warning' : 'success'}
        />
        <StatCard
          href="/barang?status=AMAN"
          label="Stok Aman"
          value={formatNumber(kpis.safeCount)}
          hint={`${formatPercent(safeShare)} dari ${kpis.totalProducts} SKU · ${kpis.overstockCount} menumpuk`}
          icon={<CircleCheck className="h-5 w-5" />}
          tone="success"
        />
      </section>

      {/* Statistik ringkas sekunder: nilai, penjualan, pesanan */}
      <section aria-label="Ringkasan nilai, penjualan, dan pesanan" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Link href={reportHref} className={SECONDARY_CARD}>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary" aria-hidden="true">
            <Calculator className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-ink-2">Nilai Persediaan</p>
            <p className="mt-0.5 text-lg font-extrabold tracking-[-0.02em] text-ink tabular" title={formatCurrency(kpis.stockValue)}>
              {formatCurrency(kpis.stockValue, true)}
            </p>
            <p className="text-2xs text-ink-3">Harga jual × jumlah stok saat ini</p>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden="true" />
        </Link>
        <Link href={reportHref} className={SECONDARY_CARD}>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary" aria-hidden="true">
            <ShoppingBag className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-ink-2">Penjualan 7 hari</p>
            <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-lg font-extrabold tracking-[-0.02em] text-ink tabular">
              {formatNumber(kpis.sales7)} <span className="text-xs font-semibold text-ink-3">unit</span>
              {change !== null ? (
                <span className={cn('inline-flex items-center gap-0.5 text-xs font-bold tabular', change >= 0 ? 'text-success' : 'text-danger')}>
                  {change >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" /> : <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />}
                  {formatSignedPercent(change)}
                </span>
              ) : null}
            </p>
            <p className="text-2xs text-ink-3">
              {change === null ? 'belum ada pembanding' : data.salesThroughToday ? 'dibanding 7 hari sebelumnya' : `dibanding 7 hari sebelumnya · data hingga ${throughLabel}`}
            </p>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden="true" />
        </Link>
        <Link href={reportHref} className={SECONDARY_CARD}>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-50 text-accent" aria-hidden="true">
            <Banknote className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-ink-2">Pendapatan 7 hari</p>
            <p className="mt-0.5 text-lg font-extrabold tracking-[-0.02em] text-ink tabular" title={formatCurrency(kpis.revenue7)}>
              {formatCurrency(kpis.revenue7, true)}
            </p>
            <p className="text-2xs text-ink-3">dari penjualan contoh</p>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden="true" />
        </Link>
        <Link href={ordersHref} className={SECONDARY_CARD}>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-success-soft text-success" aria-hidden="true">
            <ClipboardCheck className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-ink-2">Pesanan menunggu persetujuan</p>
            <p className="mt-0.5 text-lg font-extrabold tracking-[-0.02em] text-ink tabular">
              {kpis.pendingOrders} <span className="text-xs font-semibold text-ink-3">pesanan</span>
            </p>
            <p className="text-2xs text-ink-3">berstatus Menunggu Persetujuan</p>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden="true" />
        </Link>
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.72fr)_minmax(0,1fr)] xl:items-start">
        {/* Kolom kiri */}
        <div className="flex min-w-0 flex-col gap-5">
          <Card className="overflow-hidden">
            <CardHeader
              title="Penjualan 7 Hari Terakhir"
              description={
                data.salesThroughToday
                  ? 'Unit terjual per hari dari data penjualan contoh'
                  : `Unit terjual per hari · data terbaru hingga ${throughLabel}`
              }
              action={
                <Badge tone={changeTone} withDot>
                  {change === null ? 'Tanpa pembanding' : `${formatSignedPercent(change)} vs minggu lalu`}
                </Badge>
              }
            />
            <CardBody className="pt-3">
              <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="text-2xl font-extrabold tracking-[-0.02em] text-ink tabular">
                    {formatNumber(kpis.sales7)} <span className="text-md font-semibold text-ink-3">unit</span>
                  </p>
                  <p className="text-sm text-ink-2">
                    Pendapatan <span className="font-semibold text-ink tabular">{formatCurrency(kpis.revenue7)}</span>
                  </p>
                </div>
                <p className="text-xs text-ink-3">Diperbarui {formatRelativeTime(data.generatedAt)}</p>
              </div>
              <div className="h-[240px] w-full sm:h-[264px]" role="img" aria-label="Grafik penjualan tujuh hari terakhir">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.sales7} margin={{ top: 12, right: 8, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="dashboardSalesFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#5745D9" stopOpacity={0.28} />
                        <stop offset="100%" stopColor="#5745D9" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E7E9F2" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: '#5C6280', fontSize: 12 }} dy={8} />
                    <YAxis tickLine={false} axisLine={false} tick={{ fill: '#8B90A7', fontSize: 12 }} allowDecimals={false} width={48} />
                    <Tooltip content={<SalesTooltip />} cursor={{ stroke: '#C9C2F5', strokeWidth: 1.5 }} />
                    <Area
                      type="monotone"
                      dataKey="units"
                      name="Unit terjual"
                      stroke="#5745D9"
                      strokeWidth={2.5}
                      fill="url(#dashboardSalesFill)"
                      dot={{ r: 3, fill: '#5745D9', strokeWidth: 2, stroke: '#fff' }}
                      activeDot={{ r: 5, fill: '#5745D9', strokeWidth: 2, stroke: '#fff' }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              {canViewReports ? (
                <div className="mt-4 flex justify-end border-t border-line pt-3">
                  <Link
                    href="/laporan"
                    className="inline-flex items-center gap-1.5 rounded-control text-sm font-semibold text-primary transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                  >
                    Lihat laporan penjualan
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              ) : null}
            </CardBody>
          </Card>

          {forecast ? (
            <Card>
              <CardHeader
                title="Rekomendasi Pesanan"
                description="Barang yang perlu dipesan dari prediksi kebutuhan 30 hari"
                action={
                  <Link
                    href="/prediksi"
                    className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
                  >
                    Buka Prediksi
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                }
              />
              <CardBody className="flex flex-col gap-4 px-5 pb-5 pt-4">
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { label: 'Kebutuhan 7 hari', value: forecast.predicted7Total },
                    { label: 'Kebutuhan 14 hari', value: forecast.predicted14Total },
                    { label: 'Kebutuhan 30 hari', value: forecast.predicted30Total },
                  ].map((item) => (
                    <div key={item.label} className="rounded-panel border border-line bg-inset/60 px-3 py-2.5">
                      <p className="text-xs font-semibold text-ink-2">{item.label}</p>
                      <p className="mt-0.5 text-lg font-extrabold tracking-[-0.02em] text-ink tabular">
                        {formatNumber(item.value)} <span className="text-2xs font-semibold text-ink-3">unit</span>
                      </p>
                    </div>
                  ))}
                </div>

                {data.topRecommendations.length === 0 ? (
                  <EmptyState
                    icon={<PackageCheck className="h-6 w-6" />}
                    title="Belum ada rekomendasi"
                    description="Semua barang diperkirakan cukup untuk 30 hari ke depan."
                    className="py-7"
                  />
                ) : (
                  <>
                    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {data.topRecommendations.map((item) => (
                        <li key={item.productId}>
                          <Link
                            href={can(role, 'orders.view') ? `/pemesanan?produk=${item.productId}` : `/prediksi?produk=${item.productId}`}
                            className="group flex h-full flex-col gap-3 rounded-panel border border-line bg-inset/50 p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary-100 hover:bg-white hover:shadow-popover"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-bold text-ink">{item.name}</p>
                                <p className="mt-0.5 truncate text-xs text-ink-2">{item.supplierName}</p>
                              </div>
                              <UrgencyBadge urgency={item.urgency} label={item.urgencyLabel} className="shrink-0" />
                            </div>
                            <div className="mt-auto flex items-end justify-between gap-2">
                              <div>
                                <p className="text-2xs font-semibold text-ink-3">Stok saat ini</p>
                                <p className="text-base font-extrabold tracking-[-0.01em] text-ink tabular">
                                  {formatNumber(item.currentStock)} <span className="text-2xs font-semibold text-ink-3">{item.unit}</span>
                                </p>
                              </div>
                              <ArrowRight
                                className="mb-1.5 h-4 w-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                                aria-hidden="true"
                              />
                              <div className="text-right">
                                <p className="text-2xs font-semibold text-primary-700">Saran pesan</p>
                                <p className="text-base font-extrabold tracking-[-0.01em] text-primary-700 tabular">
                                  {formatNumber(item.recommendedQty)} <span className="text-2xs font-semibold text-primary-700/70">{item.unit}</span>
                                </p>
                              </div>
                            </div>
                          </Link>
                        </li>
                      ))}
                    </ul>
                    <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-xs leading-relaxed text-ink-2">
                        <span className="font-semibold text-ink">{formatNumber(forecast.needOrderCount)} barang</span> disarankan dipesan,{' '}
                        <span className="font-semibold text-ink">{formatNumber(forecast.criticalCount)} di antaranya kritis</span>.
                      </p>
                      <Link
                        href="/pemesanan?tab=rekomendasi"
                        className={buttonStyles({ variant: 'soft', size: 'sm', className: 'w-full shrink-0 sm:w-auto' })}
                      >
                        {canCreateOrder ? 'Buat pesanan dari rekomendasi' : 'Lihat semua rekomendasi'}
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </>
                )}
              </CardBody>
            </Card>
          ) : null}

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <Card className="flex min-w-0 flex-col">
              <CardHeader
                title="Transaksi Terbaru"
                description="Pergerakan stok terakhir"
                action={
                  can(role, 'reports.view') ? (
                    <Link href="/laporan" className="text-sm font-semibold text-primary hover:underline">
                      Laporan
                    </Link>
                  ) : (
                    <Link href="/barang" className="text-sm font-semibold text-primary hover:underline">
                      Data Barang
                    </Link>
                  )
                }
              />
              <CardBody className="flex-1 px-2 pb-3 pt-2">
                {data.recentTransactions.length === 0 ? (
                  <EmptyState title="Belum ada transaksi" description="Pergerakan stok akan muncul di sini." className="py-8" />
                ) : (
                  <ul className="divide-y divide-line">
                    {data.recentTransactions.map((txn) => {
                      const style = TXN_STYLE[txn.type] ?? TXN_STYLE.ADJUSTMENT;
                      const Icon = style.Icon;
                      return (
                        <li key={txn.id}>
                          <Link
                            href={`/barang?produk=${txn.productId}`}
                            className="group flex items-start gap-3 rounded-control px-3 py-2.5 transition-colors hover:bg-inset focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                          >
                            <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', style.wrap)} aria-hidden="true">
                              <Icon className="h-4 w-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-bold text-ink transition-colors group-hover:text-primary">{txn.productName}</p>
                              <p className="text-xs leading-snug text-ink-2">
                                {txn.typeLabel}
                                {txn.userName ? ` · ${txn.userName}` : ''} · {formatRelativeTime(txn.createdAt)}
                              </p>
                            </div>
                            <div className="shrink-0 text-right">
                              <p className={cn('text-sm font-bold tabular', txn.quantity > 0 ? 'text-success' : 'text-ink')}>
                                {formatSignedNumber(txn.quantity)} {txn.unit}
                              </p>
                              <p className="text-xs text-ink-3 tabular">Stok {formatNumber(txn.stockAfter)}</p>
                            </div>
                            <ChevronRight
                              className="mt-1.5 h-4 w-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                              aria-hidden="true"
                            />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardBody>
            </Card>

            <Card className="flex min-w-0 flex-col">
              <CardHeader title="Stok per Kategori" description="Total unit tersedia saat ini" />
              <CardBody className="flex-1 pt-4">
                {data.categoryBreakdown.length === 0 ? (
                  <EmptyState title="Belum ada barang" className="py-8" />
                ) : (
                  <ul className="flex flex-col gap-4">
                    {data.categoryBreakdown.map((category, index) => (
                      <li key={category.categoryId}>
                        <Link
                          href={`/barang?kategori=${category.categoryId}`}
                          className="group -m-2 block rounded-control p-2 transition-colors hover:bg-inset focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                        >
                          <div className="mb-1.5 flex items-baseline justify-between gap-3">
                            <p className="truncate text-sm font-semibold text-ink transition-colors group-hover:text-primary">{category.name}</p>
                            <p className="shrink-0 text-sm font-bold text-ink tabular">
                              {formatNumber(category.quantity)} <span className="text-xs font-medium text-ink-3">unit</span>
                            </p>
                          </div>
                          <div className="h-2.5 overflow-hidden rounded-full bg-inset">
                            <div
                              className={cn(
                                'h-full rounded-full',
                                index % 2 === 0 ? 'bg-gradient-to-r from-primary to-[#7c6cf0]' : 'bg-gradient-to-r from-accent to-[#5b8df5]'
                              )}
                              style={{ width: `${Math.max(6, Math.round((category.quantity / maxCategoryQty) * 100))}%` }}
                            />
                          </div>
                          <p className="mt-1 flex items-center justify-between gap-2 text-xs text-ink-3">
                            <span>{category.productCount} barang</span>
                            <span className="inline-flex items-center gap-0.5 font-semibold text-primary opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                              Lihat barang
                              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                          </p>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
          </div>
        </div>

        {/* Kolom kanan */}
        <div className="flex min-w-0 flex-col gap-5">
          <Card>
            <CardHeader
              title="Perlu Perhatian"
              description="Barang yang paling mendesak ditangani"
              action={
                <span className="inline-flex items-center gap-1.5 rounded-pill bg-danger-soft px-2.5 py-1 text-xs font-bold text-danger-700">
                  {data.attention.length} barang
                </span>
              }
            />
            <CardBody className="px-2 pb-3 pt-2">
              {data.attention.length === 0 ? (
                <EmptyState
                  icon={<ShieldCheck className="h-6 w-6" />}
                  title="Semua stok aman"
                  description="Tidak ada barang yang habis, menumpuk, atau mendekati kedaluwarsa."
                  className="py-8"
                />
              ) : (
                <ul className="divide-y divide-line">
                  {data.attention.map((item) => (
                    <li key={item.productId}>
                      <Link
                        href={`/barang?produk=${item.productId}`}
                        className="flex items-center gap-3 rounded-control px-3 py-2.5 transition-colors hover:bg-inset"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-ink">{item.name}</p>
                          <p className="mt-0.5 text-xs leading-snug text-ink-2">
                            {item.categoryName} · Stok{' '}
                            <span className="font-semibold text-ink tabular">
                              {formatNumber(item.quantity)} {item.unit}
                            </span>{' '}
                            / min {formatNumber(item.minStock)}
                          </p>
                          {item.status === 'KEDALUWARSA' || (item.daysToExpiry !== null && item.daysToExpiry <= 30) ? (
                            <p
                              className={cn(
                                'mt-0.5 flex items-center gap-1 text-xs font-semibold',
                                item.daysToExpiry !== null && item.daysToExpiry < 0 ? 'text-danger' : 'text-warning'
                              )}
                            >
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              {expiryLabel(item.daysToExpiry)}
                            </p>
                          ) : null}
                        </div>
                        <StockStatusBadge status={item.status} />
                        <ChevronRight className="h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <div className="px-3 pt-3">
                <Link href="/barang" className={buttonStyles({ variant: 'secondary', size: 'sm', className: 'w-full' })}>
                  Semua barang
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Notifikasi Terbaru"
              description="Peringatan & aktivitas terakhir"
              action={
                <Link href="/notifikasi" className="text-sm font-semibold text-primary hover:underline">
                  Lihat semua
                </Link>
              }
            />
            <CardBody className="px-2 pb-3 pt-2">
              {data.notifications.length === 0 ? (
                <EmptyState icon={<Bell className="h-6 w-6" />} title="Belum ada notifikasi" className="py-8" />
              ) : (
                <ul className="divide-y divide-line">
                  {data.notifications.map((notification) => {
                    const style = SEVERITY_STYLE[notification.severity];
                    const Icon = style.Icon;
                    return (
                      <li key={notification.id}>
                        <Link
                          href={resolveNotificationLink(notification.link, role, notification.productId, '/notifikasi') ?? '/notifikasi'}
                          className="flex items-start gap-3 rounded-control px-3 py-2.5 transition-colors hover:bg-inset"
                        >
                          <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', style.wrap)} aria-hidden="true">
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className={cn('text-sm text-ink', notification.readAt ? 'font-medium' : 'font-bold')}>{notification.title}</p>
                            <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-ink-2">{notification.message}</p>
                            <p className="mt-1 text-2xs font-medium text-ink-3">{formatRelativeTime(notification.createdAt)}</p>
                          </div>
                          {!notification.readAt ? <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Belum dibaca" /> : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      <p className="flex items-start gap-2 rounded-panel border border-line bg-surface/70 px-4 py-3 text-xs leading-relaxed text-ink-3">
        <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          Seluruh angka pada dashboard berasal dari data contoh (simulasi) yang tersimpan di database. Rekomendasi pesanan dihitung dengan
          metode statistik dari riwayat penjualan, stok saat ini, dan waktu kirim supplier — bukan model AI generatif.
        </span>
      </p>
    </div>
  );
}
