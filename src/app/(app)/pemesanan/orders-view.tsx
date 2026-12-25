'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Ban,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  Info,
  PackageCheck,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  ShoppingCart,
  Truck,
  Wallet,
} from 'lucide-react';
import { ApiClientError, apiFetch, getErrorMessage, zodFieldErrors } from '@/lib/client';
import { can, type Role } from '@/lib/roles';
import { ORDER_STATUS_META } from '@/lib/orders';
import {
  cn,
  formatCurrency,
  formatDateTime,
  formatNumber,
  formatRelativeTime,
} from '@/lib/utils';
import { createOrderSchema } from '@/lib/validations';
import type {
  ForecastUrgency,
  PurchaseOrderDTO,
  PurchaseOrderStatus,
  RecommendationDTO,
} from '@/types/stoqo';
import { PageHeader, StatCard, EmptyState, InfoNote } from '@/components/ui/misc';
import { Card } from '@/components/ui/card';
import { Badge, OrderStatusBadge, StockStatusBadge, UrgencyBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Modal } from '@/components/ui/modal';
import { Field, FormError } from '@/components/ui/field';
import { Pagination } from '@/components/ui/pagination';
import { useToast } from '@/components/ui/toast';

type TabKey = 'rekomendasi' | 'pesanan';
type OrderFilter = 'ALL' | PurchaseOrderStatus;
type ApprovalAction = 'APPROVE' | 'CANCEL' | 'RECEIVE';

interface OrdersData {
  recommendations: RecommendationDTO[];
  orders: PurchaseOrderDTO[];
  summary: {
    needOrder: number;
    submitted: number;
    approved: number;
    receivedThisMonth: number;
    totalActiveValue: number;
  };
}

const ORDER_PAGE_SIZE = 5;

const STATUS_FILTERS: { value: OrderFilter; label: string }[] = [
  { value: 'ALL', label: 'Semua' },
  { value: 'SUBMITTED', label: 'Menunggu Persetujuan' },
  { value: 'APPROVED', label: 'Disetujui' },
  { value: 'RECEIVED', label: 'Diterima' },
  { value: 'CANCELLED', label: 'Dibatalkan' },
];

const REC_URGENCY_FILTERS: { value: 'ALL' | ForecastUrgency; label: string }[] = [
  { value: 'ALL', label: 'Semua urgensi' },
  { value: 'KRITIS', label: 'Kritis' },
  { value: 'TINGGI', label: 'Tinggi' },
  { value: 'SEDANG', label: 'Sedang' },
];

function stockoutLabel(days: number | null): string {
  if (days === null) return '> 180 hari';
  if (days === 0) return 'Sudah habis';
  return `${days} hari lagi`;
}

function emitUnread(unread: number) {
  window.dispatchEvent(new CustomEvent<number>('stoqo:unread', { detail: unread }));
}

export function OrdersView({
  initialData,
  role,
  initialTab,
  initialProductId,
  initialOrderId,
}: {
  initialData: OrdersData;
  role: Role;
  initialTab: TabKey;
  initialProductId: string | null;
  initialOrderId: string | null;
}) {
  const toast = useToast();
  const canCreate = can(role, 'orders.create');
  const canApprove = can(role, 'orders.approve');
  const canCancel = can(role, 'orders.cancel');
  const canReceive = can(role, 'orders.receive');

  const [data, setData] = useState<OrdersData>(initialData);
  const [tab, setTab] = useState<TabKey>(initialTab);
  const [refreshing, setRefreshing] = useState(false);

  const [recSearch, setRecSearch] = useState('');
  const [recFilter, setRecFilter] = useState<'ALL' | ForecastUrgency>('ALL');

  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatus, setOrderStatus] = useState<OrderFilter>('ALL');
  const [orderPage, setOrderPage] = useState(1);

  const [highlightProductId, setHighlightProductId] = useState<string | null>(
    initialTab === 'rekomendasi' ? initialProductId : null
  );
  const [highlightOrderId, setHighlightOrderId] = useState<string | null>(initialOrderId);
  const [missingProductNote, setMissingProductNote] = useState<boolean>(() => {
    if (initialTab !== 'rekomendasi' || !initialProductId) return false;
    return !initialData.recommendations.some((item) => item.productId === initialProductId);
  });

  const [orderDialog, setOrderDialog] = useState<{ product: RecommendationDTO } | null>(() => {
    if (initialTab !== 'rekomendasi' || !canCreate || !initialProductId) return null;
    const rec = initialData.recommendations.find((item) => item.productId === initialProductId);
    return rec && !rec.activeOrder ? { product: rec } : null;
  });
  const [cancelTarget, setCancelTarget] = useState<PurchaseOrderDTO | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [receiveTarget, setReceiveTarget] = useState<PurchaseOrderDTO | null>(null);
  const [pendingAction, setPendingAction] = useState<{ id: string; action: ApprovalAction } | null>(null);

  const orderRefs = useRef<Map<string, HTMLElement>>(new Map());

  const { recommendations, orders, summary } = data;

  const refresh = useCallback(async (): Promise<OrdersData | null> => {
    setRefreshing(true);
    try {
      const next = await apiFetch<OrdersData>('/api/orders');
      setData(next);
      try {
        const notif = await apiFetch<{ counts: { unread: number } }>('/api/notifications');
        emitUnread(notif.counts.unread);
      } catch {
        // Badge notifikasi akan diperbarui saat halaman berikutnya dimuat.
      }
      return next;
    } catch (error) {
      toast.error(getErrorMessage(error));
      return null;
    } finally {
      setRefreshing(false);
    }
  }, [toast]);

  useEffect(() => {
    if (tab !== 'pesanan' || !highlightOrderId) return;
    const node = orderRefs.current.get(highlightOrderId);
    if (node) node.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [tab, highlightOrderId, orders]);

  function setUrl(tabKey: TabKey, extra?: { produk?: string | null; order?: string | null }) {
    const params = new URLSearchParams();
    params.set('tab', tabKey);
    if (extra?.produk) params.set('produk', extra.produk);
    if (extra?.order) params.set('order', extra.order);
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
  }

  function changeTab(next: TabKey) {
    setTab(next);
    setOrderDialog(null);
    setHighlightProductId(null);
    setMissingProductNote(false);
    setUrl(next, next === 'pesanan' ? { order: highlightOrderId } : {});
  }

  function openOrder(orderId: string) {
    setTab('pesanan');
    setOrderStatus('ALL');
    setOrderSearch('');
    setOrderPage(1);
    setHighlightOrderId(orderId);
    setHighlightProductId(null);
    setUrl('pesanan', { order: orderId });
  }

  async function runAction(order: PurchaseOrderDTO, action: ApprovalAction, reason?: string): Promise<boolean> {
    if (pendingAction) return false;
    setPendingAction({ id: order.id, action });
    try {
      const body: { action: ApprovalAction; reason?: string } = { action };
      if (action === 'CANCEL' && reason?.trim()) body.reason = reason.trim();
      const result = await apiFetch<{ order: PurchaseOrderDTO; message: string }>(`/api/orders/${order.id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      toast.success(result.message);
      setHighlightOrderId(order.id);
      if (action !== 'CANCEL') {
        setTab('pesanan');
        setHighlightProductId(null);
        setUrl('pesanan', { order: order.id });
      }
      await refresh();
      return true;
    } catch (error) {
      toast.error(getErrorMessage(error));
      return false;
    } finally {
      setPendingAction(null);
    }
  }

  async function handleCreated(order: PurchaseOrderDTO, message: string) {
    toast.success(message);
    setOrderDialog(null);
    setHighlightProductId(null);
    setMissingProductNote(false);
    setOrderStatus('ALL');
    setOrderSearch('');
    setOrderPage(1);
    setHighlightOrderId(order.id);
    setTab('pesanan');
    setUrl('pesanan', { order: order.id });
    await refresh();
  }

  /* ------------------------------ Rekomendasi ------------------------------ */

  const recCounts = useMemo(() => {
    const counts: Record<'ALL' | ForecastUrgency, number> = { ALL: recommendations.length, KRITIS: 0, TINGGI: 0, SEDANG: 0, AMAN: 0 };
    for (const item of recommendations) counts[item.urgency] += 1;
    return counts;
  }, [recommendations]);

  const filteredRecommendations = useMemo(() => {
    const query = recSearch.trim().toLowerCase();
    return recommendations.filter((item) => {
      if (recFilter !== 'ALL' && item.urgency !== recFilter) return false;
      if (query && !`${item.name} ${item.sku} ${item.categoryName} ${item.supplierName}`.toLowerCase().includes(query)) return false;
      return true;
    });
  }, [recommendations, recSearch, recFilter]);

  /* -------------------------------- Pesanan -------------------------------- */

  const orderCounts = useMemo(() => {
    const counts: Record<OrderFilter, number> = { ALL: orders.length, SUBMITTED: 0, APPROVED: 0, RECEIVED: 0, CANCELLED: 0 };
    for (const order of orders) counts[order.status] += 1;
    return counts;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const query = orderSearch.trim().toLowerCase();
    return orders.filter((order) => {
      if (orderStatus !== 'ALL' && order.status !== orderStatus) return false;
      if (
        query &&
        !`${order.orderNumber} ${order.productName} ${order.productSku} ${order.supplierName} ${order.createdByName}`
          .toLowerCase()
          .includes(query)
      ) {
        return false;
      }
      return true;
    });
  }, [orders, orderSearch, orderStatus]);

  const orderPageCount = Math.max(1, Math.ceil(filteredOrders.length / ORDER_PAGE_SIZE));
  const safeOrderPage = Math.min(orderPage, orderPageCount);
  const pagedOrders = filteredOrders.slice((safeOrderPage - 1) * ORDER_PAGE_SIZE, safeOrderPage * ORDER_PAGE_SIZE);

  const activeOrderFilteredOut =
    tab === 'pesanan' && highlightOrderId && !filteredOrders.some((order) => order.id === highlightOrderId);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={
          <>
            <ShoppingCart className="h-4 w-4" aria-hidden="true" />
            Pengadaan &amp; persetujuan supplier
          </>
        }
        title="Pemesanan"
        description="Tindak lanjuti rekomendasi dari prediksi statistik, ajukan pesanan ke supplier, lalu setujui dan terima barang dengan pembaruan stok otomatis."
        actions={
          <Button variant="secondary" onClick={() => void refresh()} loading={refreshing}>
            {!refreshing ? <RefreshCw className="h-4 w-4" aria-hidden="true" /> : null}
            Muat ulang
          </Button>
        }
      />

      {/* Ringkasan */}
      <section aria-label="Ringkasan pemesanan" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Perlu Dipesan"
          value={formatNumber(summary.needOrder)}
          hint={
            summary.needOrder > 0
              ? 'Barang dengan rekomendasi pesan dan belum ada pesanan aktif'
              : 'Semua rekomendasi sudah memiliki pesanan aktif'
          }
          icon={<ClipboardList className="h-5 w-5" />}
          tone={summary.needOrder > 0 ? 'primary' : 'success'}
        />
        <StatCard
          label="Menunggu Persetujuan"
          value={formatNumber(summary.submitted)}
          hint="Perlu ditinjau Manajer Toko"
          icon={<Clock className="h-5 w-5" />}
          tone={summary.submitted > 0 ? 'warning' : 'success'}
        />
        <StatCard
          label="Disetujui"
          value={formatNumber(summary.approved)}
          hint="Menunggu barang dikirim lalu diterima"
          icon={<Truck className="h-5 w-5" />}
          tone="accent"
        />
        <StatCard
          label="Nilai Pesanan Aktif"
          value={<span title={formatCurrency(summary.totalActiveValue)}>{formatCurrency(summary.totalActiveValue, true)}</span>}
          hint={`${summary.receivedThisMonth} pesanan diterima bulan ini`}
          icon={<Wallet className="h-5 w-5" />}
          tone="success"
        />
      </section>

      {/* Tab */}
      <div className="flex flex-col gap-4">
        <div
          role="tablist"
          aria-label="Bagian pemesanan"
          className="flex w-full gap-1.5 rounded-panel border border-line bg-inset p-1 sm:w-fit"
        >
          {(
            [
              { key: 'rekomendasi' as TabKey, label: 'Rekomendasi Pesanan', icon: ClipboardList, count: recommendations.length },
              { key: 'pesanan' as TabKey, label: 'Daftar Pesanan', icon: ShoppingBag, count: orders.length },
            ]
          ).map((item) => {
            const active = tab === item.key;
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                id={`tab-${item.key}`}
                aria-selected={active}
                aria-controls={`panel-${item.key}`}
                onClick={() => changeTab(item.key)}
                className={cn(
                  'flex flex-1 items-center justify-center gap-2 rounded-[8px] px-3 py-2.5 text-sm font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 sm:flex-none sm:px-4',
                  active
                    ? 'bg-white text-primary-700 shadow-[0_1px_3px_rgba(20,23,58,0.12)]'
                    : 'text-ink-2 hover:text-ink'
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {item.label}
                <span
                  className={cn(
                    'rounded-pill px-1.5 py-0.5 text-2xs font-bold leading-none tabular',
                    active ? 'bg-primary-50 text-primary-700' : 'bg-white text-ink-2'
                  )}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* ------------------------------ Tab rekomendasi ------------------------------ */}
        {tab === 'rekomendasi' ? (
          <div id="panel-rekomendasi" role="tabpanel" aria-labelledby="tab-rekomendasi" className="flex flex-col gap-4">
            {missingProductNote ? (
              <InfoNote tone="info" icon={<Info className="h-4 w-4" />}>
                <span className="font-semibold">Barang yang Anda pilih sudah tidak memerlukan pesanan.</span> Stok atau hasil prediksinya
                mungkin sudah berubah. Pilih barang lain dari rekomendasi di bawah ini.
                <button
                  type="button"
                  onClick={() => setMissingProductNote(false)}
                  className="ml-2 font-semibold underline underline-offset-2 hover:text-accent-600"
                >
                  Tutup
                </button>
              </InfoNote>
            ) : null}

            <Card className="p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="relative w-full lg:max-w-sm">
                  <label htmlFor="rec-search" className="sr-only">
                    Cari barang dalam rekomendasi
                  </label>
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
                  <input
                    id="rec-search"
                    type="search"
                    value={recSearch}
                    onChange={(event) => setRecSearch(event.target.value)}
                    placeholder="Cari nama barang, SKU, kategori, supplier…"
                    className="field-input pl-10"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Saring rekomendasi berdasarkan urgensi">
                  {REC_URGENCY_FILTERS.map((option) => {
                    const active = recFilter === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setRecFilter(option.value)}
                        aria-pressed={active}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-pill border px-3 py-1.5 text-xs font-semibold transition-colors',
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
                          {recCounts[option.value]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </Card>

            {recommendations.length === 0 ? (
              <Card>
                <EmptyState
                  icon={<PackageCheck className="h-6 w-6" />}
                  title="Belum ada rekomendasi pesanan"
                  description="Semua barang diperkirakan cukup untuk 30 hari ke depan berdasarkan prediksi statistik. Rekomendasi baru akan muncul saat stok mendekati titik pesan ulang."
                />
              </Card>
            ) : filteredRecommendations.length === 0 ? (
              <Card>
                <EmptyState
                  icon={<Search className="h-6 w-6" />}
                  title="Tidak ada rekomendasi yang cocok"
                  description="Ubah kata kunci pencarian atau pilih filter urgensi lain."
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setRecSearch('');
                        setRecFilter('ALL');
                      }}
                    >
                      Hapus filter
                    </Button>
                  }
                />
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                {filteredRecommendations.map((rec) => {
                  const highlighted = highlightProductId === rec.productId;
                  const active = rec.activeOrder;
                  const stockTone =
                    rec.currentStock <= 0 ? 'text-danger' : rec.currentStock <= rec.minStock ? 'text-warning-700' : 'text-ink';
                  const urgencyAccent =
                    {
                      KRITIS: 'before:from-danger before:to-[#f0707a]',
                      TINGGI: 'before:from-warning before:to-[#e2a23f]',
                      SEDANG: 'before:from-accent before:to-[#6aa2f5]',
                      AMAN: 'before:from-success before:to-[#3fb48c]',
                    }[rec.urgency] ?? 'before:from-primary before:to-[#7c6cf0]';
                  return (
                    <article
                      key={rec.productId}
                      aria-label={`Rekomendasi pesanan ${rec.name}`}
                      className={cn(
                        'relative flex flex-col overflow-hidden rounded-card border bg-surface shadow-card transition-all duration-200 before:absolute before:inset-y-0 before:left-0 before:w-1.5 before:bg-gradient-to-b hover:-translate-y-0.5 hover:shadow-popover',
                        urgencyAccent,
                        highlighted ? 'border-primary ring-2 ring-primary/25' : 'border-line'
                      )}
                    >
                      <div className="flex flex-1 flex-col gap-3.5 py-4 pl-5 pr-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge tone="neutral">{rec.categoryName}</Badge>
                              <StockStatusBadge status={rec.stockStatus} />
                            </div>
                            <h3 className="mt-2 text-lg font-bold leading-snug tracking-[-0.01em] text-ink">{rec.name}</h3>
                            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-ink-2">
                              <span className="font-medium text-ink-3">{rec.sku}</span>
                              <span className="text-line-strong">·</span>
                              <span className="truncate">{rec.supplierName}</span>
                              <span className="text-line-strong">·</span>
                              <span className="inline-flex items-center gap-1">
                                <Truck className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                                kirim {rec.supplierLeadTime} hari
                              </span>
                            </p>
                          </div>
                          <UrgencyBadge urgency={rec.urgency} label={rec.urgencyLabel} className="shrink-0" />
                        </div>

                        <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
                          <div className="flex flex-1 items-center justify-between gap-2 rounded-panel border border-line bg-inset/70 px-3.5 py-2.5">
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-ink-2">Stok saat ini</p>
                              <p className={cn('text-xl font-extrabold leading-tight tracking-[-0.02em] tabular', stockTone)}>
                                {formatNumber(rec.currentStock)}{' '}
                                <span className="text-xs font-semibold text-ink-3">{rec.unit}</span>
                              </p>
                              <p className="truncate text-2xs text-ink-3 tabular">Min {formatNumber(rec.minStock)}</p>
                            </div>
                            <ArrowRight className="h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
                            <div className="min-w-0 text-right">
                              <p className="text-xs font-semibold text-ink-2">Kebutuhan 30 hari</p>
                              <p className="text-xl font-extrabold leading-tight tracking-[-0.02em] text-ink tabular">
                                {formatNumber(rec.predicted30)}{' '}
                                <span className="text-xs font-semibold text-ink-3">{rec.unit}</span>
                              </p>
                              <p className="truncate text-2xs text-ink-3 tabular">
                                7 hari: {formatNumber(rec.predicted7)} {rec.unit}
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center justify-between gap-x-3 rounded-panel bg-gradient-to-br from-primary to-[#7c6cf0] px-3.5 py-2.5 text-white shadow-primary sm:flex-col sm:items-end sm:justify-center sm:gap-x-0">
                            <p className="text-xs font-semibold text-white/85 sm:order-1">Saran pesan</p>
                            <p className="text-2xl font-extrabold leading-tight tracking-[-0.02em] tabular sm:order-2">
                              {formatNumber(rec.recommendedQty)}{' '}
                              <span className="text-xs font-semibold text-white/85">{rec.unit}</span>
                            </p>
                            <p className="text-2xs font-medium text-white/80 tabular sm:order-3 sm:mt-0.5">
                              {formatCurrency(rec.estimatedCost, true)}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-ink-2">
                          <span className="inline-flex items-center gap-1.5">
                            <CalendarClock className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                            Perkiraan habis{' '}
                            <span
                              className={cn(
                                'font-semibold',
                                rec.daysToStockout !== null && rec.daysToStockout <= rec.supplierLeadTime ? 'text-danger' : 'text-ink'
                              )}
                            >
                              {stockoutLabel(rec.daysToStockout)}
                            </span>
                          </span>
                          <span className="tabular">
                            {formatNumber(rec.recommendedQty)} × {formatCurrency(rec.price)} ={' '}
                            <span className="font-semibold text-ink">{formatCurrency(rec.estimatedCost)}</span>
                          </span>
                        </div>

                        {active ? (
                          <div className="mt-auto flex flex-col gap-2.5 rounded-panel border border-accent-100 bg-accent-50/70 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0">
                              <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-ink">
                                <span className="tabular">Pesanan aktif {active.orderNumber}</span>
                                <OrderStatusBadge status={active.status} />
                              </p>
                              <p className="mt-0.5 text-xs leading-relaxed text-ink-2">
                                {formatNumber(active.quantity)} {rec.unit} · dibuat {formatRelativeTime(active.createdAt)} ·{' '}
                                {ORDER_STATUS_META[active.status].description}
                              </p>
                            </div>
                            <Button variant="secondary" size="sm" className="shrink-0" onClick={() => openOrder(active.id)}>
                              Lihat pesanan
                              <ChevronRight className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </div>
                        ) : canCreate ? (
                          <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3.5">
                            <p className="text-xs text-ink-2">
                              Siap diajukan ke supplier · <span className="font-semibold text-ink">menunggu persetujuan Manajer Toko</span>
                            </p>
                            <Button
                              size="sm"
                              className="shrink-0"
                              onClick={() => {
                                setHighlightProductId(rec.productId);
                                setMissingProductNote(false);
                                setUrl('rekomendasi', { produk: rec.productId });
                                setOrderDialog({ product: rec });
                              }}
                            >
                              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                              Buat Pesanan
                            </Button>
                          </div>
                        ) : (
                          <p className="mt-auto rounded-panel border border-line bg-inset px-3.5 py-2.5 text-xs leading-relaxed text-ink-2">
                            <Info className="mr-1 inline h-3.5 w-3.5 align-[-2px] text-ink-3" aria-hidden="true" />
                            Pesanan dibuat oleh Tim Pengadaan atau Admin Sistem.
                            {canApprove ? ' Anda dapat menyetujui pesanan yang masuk di tab Daftar Pesanan.' : ''}
                          </p>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            <InfoNote tone="neutral" icon={<Info className="h-4 w-4" />}>
              <span className="font-semibold text-ink">Cara kerja rekomendasi:</span> jumlah saran dihitung dari proyeksi kebutuhan 30 hari
              ditambah stok pengaman, dikurangi stok saat ini (minimal mengisi hingga batas stok minimum). Setiap barang hanya dapat memiliki
              satu pesanan aktif. Rekomendasi memakai metode statistik dari data penjualan contoh, bukan model AI generatif.
            </InfoNote>
          </div>
        ) : (
          /* -------------------------------- Tab pesanan -------------------------------- */
          <div id="panel-pesanan" role="tabpanel" aria-labelledby="tab-pesanan" className="flex flex-col gap-4">
            {activeOrderFilteredOut ? (
              <InfoNote tone="info" icon={<Info className="h-4 w-4" />}>
                <span className="font-semibold">Pesanan yang dituju tidak tampil karena filter.</span> Hapus filter status atau pencarian
                untuk melihatnya kembali.
                <button
                  type="button"
                  onClick={() => {
                    setOrderStatus('ALL');
                    setOrderSearch('');
                    setOrderPage(1);
                  }}
                  className="ml-2 font-semibold underline underline-offset-2 hover:text-accent-600"
                >
                  Tampilkan semua pesanan
                </button>
              </InfoNote>
            ) : null}

            <Card className="p-4">
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="relative w-full lg:max-w-sm">
                    <label htmlFor="order-search" className="sr-only">
                      Cari pesanan
                    </label>
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
                    <input
                      id="order-search"
                      type="search"
                      value={orderSearch}
                      onChange={(event) => {
                        setOrderSearch(event.target.value);
                        setOrderPage(1);
                      }}
                      placeholder="Cari nomor pesanan, barang, supplier, pembuat…"
                      className="field-input pl-10"
                    />
                  </div>
                  <p className="text-sm text-ink-2">
                    Menampilkan <span className="font-semibold text-ink tabular">{filteredOrders.length}</span> dari{' '}
                    <span className="font-semibold text-ink tabular">{orders.length}</span> pesanan
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Saring pesanan berdasarkan status">
                  {STATUS_FILTERS.map((option) => {
                    const active = orderStatus === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => {
                          setOrderStatus(option.value);
                          setOrderPage(1);
                        }}
                        aria-pressed={active}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-pill border px-3 py-1.5 text-xs font-semibold transition-colors',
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
                          {orderCounts[option.value]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </Card>

            {orders.length === 0 ? (
              <Card>
                <EmptyState
                  icon={<ShoppingBag className="h-6 w-6" />}
                  title="Belum ada pesanan"
                  description={
                    canCreate
                      ? 'Buka tab Rekomendasi Pesanan untuk membuat pesanan pertama dari saran prediksi stok.'
                      : 'Pesanan yang dibuat Tim Pengadaan akan muncul di halaman ini untuk ditinjau.'
                  }
                  action={
                    canCreate && recommendations.length > 0 ? (
                      <Button size="sm" onClick={() => changeTab('rekomendasi')}>
                        <ClipboardList className="h-4 w-4" aria-hidden="true" />
                        Lihat Rekomendasi
                      </Button>
                    ) : undefined
                  }
                />
              </Card>
            ) : filteredOrders.length === 0 ? (
              <Card>
                <EmptyState
                  icon={<Search className="h-6 w-6" />}
                  title="Tidak ada pesanan yang cocok"
                  description="Ubah kata kunci pencarian atau pilih status pesanan lain."
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setOrderStatus('ALL');
                        setOrderSearch('');
                        setOrderPage(1);
                      }}
                    >
                      Hapus filter
                    </Button>
                  }
                />
              </Card>
            ) : (
              <>
                <div className="flex flex-col gap-4">
                  {pagedOrders.map((order) => {
                    const highlighted = highlightOrderId === order.id;
                    const busyApprove = pendingAction?.id === order.id && pendingAction.action === 'APPROVE';
                    const busyCancel = pendingAction?.id === order.id && pendingAction.action === 'CANCEL';
                    const busyReceive = pendingAction?.id === order.id && pendingAction.action === 'RECEIVE';
                    const anyPending = pendingAction !== null;
                    const approvedDone = Boolean(order.approvedAt);
                    const receivedDone = order.status === 'RECEIVED';
                    const cancelled = order.status === 'CANCELLED';

                    return (
                      <article
                        key={order.id}
                        ref={(node) => {
                          if (node) orderRefs.current.set(order.id, node);
                          else orderRefs.current.delete(order.id);
                        }}
                        aria-label={`Pesanan ${order.orderNumber} untuk ${order.productName}`}
                        className={cn(
                          'rounded-card border bg-surface p-5 shadow-[0_1px_2px_rgba(20,23,58,0.04)] transition-all',
                          highlighted ? 'border-primary ring-2 ring-primary/25' : 'border-line'
                        )}
                      >
                        <div className="flex flex-col gap-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center rounded-pill border border-primary-100 bg-primary-50 px-2.5 py-0.5 text-xs font-bold text-primary-700 tabular">
                                  {order.orderNumber}
                                </span>
                                <OrderStatusBadge status={order.status} />
                                {highlighted ? <Badge tone="primary">Baru diperbarui</Badge> : null}
                              </div>
                              <h3 className="mt-2 text-lg font-bold leading-snug tracking-[-0.01em] text-ink">{order.productName}</h3>
                              <p className="mt-0.5 text-xs text-ink-2">
                                {order.productSku} · {order.categoryName} · {order.supplierName} (kirim {order.supplierLeadTime} hari)
                              </p>
                            </div>
                            <div className="text-left sm:text-right">
                              <p className="text-2xs font-semibold uppercase tracking-[0.08em] text-ink-3">Estimasi total</p>
                              <p className="text-xl font-extrabold tracking-[-0.02em] text-ink tabular">{formatCurrency(order.estimatedTotal)}</p>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            <div className="rounded-panel border border-primary-100 bg-primary-50 px-3 py-2.5">
                              <p className="text-2xs font-semibold text-primary-700">Jumlah pesanan</p>
                              <p className="mt-0.5 text-lg font-extrabold tracking-[-0.02em] text-primary-700 tabular">
                                {formatNumber(order.quantity)} <span className="text-2xs font-semibold text-primary-700/70">{order.unit}</span>
                              </p>
                            </div>
                            <div className="rounded-panel border border-line bg-inset/70 px-3 py-2.5">
                              <p className="text-2xs font-semibold text-ink-2">Harga satuan</p>
                              <p className="mt-0.5 text-base font-bold text-ink tabular">{formatCurrency(order.unitPrice)}</p>
                              <p className="text-2xs text-ink-3">per {order.unit}</p>
                            </div>
                            <div className="rounded-panel border border-line bg-inset/70 px-3 py-2.5">
                              <p className="text-2xs font-semibold text-ink-2">Stok saat ini</p>
                              <p className="mt-0.5 text-lg font-extrabold tracking-[-0.02em] text-ink tabular">
                                {formatNumber(order.currentStock)} <span className="text-2xs font-semibold text-ink-3">{order.unit}</span>
                              </p>
                              <p className="text-2xs text-ink-3">sebelum penerimaan</p>
                            </div>
                            <div className="rounded-panel border border-line bg-inset/70 px-3 py-2.5">
                              <p className="text-2xs font-semibold text-ink-2">Saran pesan saat ini</p>
                              <p className="mt-0.5 text-lg font-extrabold tracking-[-0.02em] text-ink tabular">
                                {formatNumber(order.recommendedQtyNow)} <span className="text-2xs font-semibold text-ink-3">{order.unit}</span>
                              </p>
                              <p className="text-2xs text-ink-3 tabular">Proyeksi 30 hari {formatNumber(order.predicted30Now)}</p>
                            </div>
                          </div>

                          {order.notes ? (
                            <p className="rounded-panel border border-line bg-inset/60 px-3.5 py-2.5 text-sm leading-relaxed text-ink-2">
                              <span className="font-semibold text-ink">Catatan:</span> {order.notes}
                            </p>
                          ) : null}

                          {cancelled && order.cancelReason ? (
                            <p className="rounded-panel border border-line bg-inset px-3.5 py-2.5 text-sm leading-relaxed text-ink-2">
                              <span className="font-semibold text-ink">Alasan pembatalan:</span> {order.cancelReason}
                            </p>
                          ) : null}

                          {/* Riwayat proses */}
                          <ol className="grid grid-cols-1 gap-2.5 rounded-panel border border-line bg-inset/50 p-3.5 sm:grid-cols-3" aria-label="Riwayat proses pesanan">
                            <li className="flex items-start gap-2.5">
                              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-white" aria-hidden="true">
                                <Check className="h-3.5 w-3.5" />
                              </span>
                              <span className="min-w-0">
                                <span className="block text-xs font-bold text-ink">Dibuat</span>
                                <span className="block text-2xs leading-relaxed text-ink-2">
                                  {formatDateTime(order.createdAt)}
                                  <br />
                                  {order.createdByName}
                                </span>
                              </span>
                            </li>
                            <li className="flex items-start gap-2.5">
                              <span
                                className={cn(
                                  'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full',
                                  approvedDone ? 'bg-accent text-white' : 'border border-line-strong bg-white text-ink-3'
                                )}
                                aria-hidden="true"
                              >
                                {approvedDone ? <Check className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
                              </span>
                              <span className="min-w-0">
                                <span className="block text-xs font-bold text-ink">Disetujui</span>
                                <span className="block text-2xs leading-relaxed text-ink-2">
                                  {approvedDone && order.approvedAt ? (
                                    <>
                                      {formatDateTime(order.approvedAt)}
                                      <br />
                                      {order.approvedByName ?? 'Manajer Toko'}
                                    </>
                                  ) : cancelled ? (
                                    'Tidak disetujui'
                                  ) : (
                                    'Menunggu persetujuan Manajer Toko'
                                  )}
                                </span>
                              </span>
                            </li>
                            <li className="flex items-start gap-2.5">
                              <span
                                className={cn(
                                  'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full',
                                  receivedDone
                                    ? 'bg-success text-white'
                                    : cancelled
                                      ? 'bg-ink-3 text-white'
                                      : 'border border-line-strong bg-white text-ink-3'
                                )}
                                aria-hidden="true"
                              >
                                {receivedDone ? <Check className="h-3.5 w-3.5" /> : cancelled ? <Ban className="h-3.5 w-3.5" /> : <Truck className="h-3.5 w-3.5" />}
                              </span>
                              <span className="min-w-0">
                                <span className={cn('block text-xs font-bold', receivedDone ? 'text-success-700' : 'text-ink')}>
                                  {receivedDone ? 'Diterima' : cancelled ? 'Dibatalkan' : 'Penerimaan barang'}
                                </span>
                                <span className="block text-2xs leading-relaxed text-ink-2">
                                  {receivedDone && order.receivedAt
                                    ? `${formatDateTime(order.receivedAt)} · stok bertambah ${formatNumber(order.quantity)} ${order.unit}`
                                    : cancelled
                                      ? `${order.cancelledAt ? formatDateTime(order.cancelledAt) : 'Dibatalkan'} · tidak menambah stok`
                                      : order.status === 'APPROVED'
                                        ? 'Menunggu barang tiba lalu ditandai diterima'
                                        : 'Menunggu persetujuan'}
                                </span>
                              </span>
                            </li>
                          </ol>

                          {/* Aksi sesuai status & peran */}
                          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
                            {order.status === 'SUBMITTED' ? (
                              <>
                                {canApprove ? (
                                  <Button
                                    size="sm"
                                    onClick={() => void runAction(order, 'APPROVE')}
                                    loading={busyApprove}
                                    disabled={anyPending && !busyApprove}
                                  >
                                    {!busyApprove ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
                                    Setujui Pesanan
                                  </Button>
                                ) : null}
                                {canCancel ? (
                                  <Button
                                    variant="danger-soft"
                                    size="sm"
                                    onClick={() => {
                                      setCancelReason('');
                                      setCancelTarget(order);
                                    }}
                                    disabled={anyPending}
                                  >
                                    <Ban className="h-4 w-4" aria-hidden="true" />
                                    Batalkan
                                  </Button>
                                ) : null}
                                {!canApprove ? (
                                  <p className="flex items-center gap-1.5 text-xs text-ink-2">
                                    <Clock className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
                                    Menunggu persetujuan Manajer Toko.
                                  </p>
                                ) : null}
                              </>
                            ) : null}

                            {order.status === 'APPROVED' ? (
                              <>
                                {canReceive ? (
                                  <Button size="sm" onClick={() => setReceiveTarget(order)} loading={busyReceive} disabled={anyPending && !busyReceive}>
                                    {!busyReceive ? <PackageCheck className="h-4 w-4" aria-hidden="true" /> : null}
                                    Tandai Diterima
                                  </Button>
                                ) : null}
                                {canCancel ? (
                                  <Button
                                    variant="danger-soft"
                                    size="sm"
                                    onClick={() => {
                                      setCancelReason('');
                                      setCancelTarget(order);
                                    }}
                                    disabled={anyPending}
                                    loading={busyCancel}
                                  >
                                    {!busyCancel ? <Ban className="h-4 w-4" aria-hidden="true" /> : null}
                                    Batalkan
                                  </Button>
                                ) : null}
                                {!canReceive ? (
                                  <p className="flex items-center gap-1.5 text-xs text-ink-2">
                                    <Truck className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                                    Barang dalam pengiriman. Tim Pengadaan atau Admin Sistem menandai diterima saat barang tiba.
                                  </p>
                                ) : (
                                  <p className="text-xs text-ink-3">Stok bertambah otomatis sebesar jumlah pesanan saat diterima.</p>
                                )}
                              </>
                            ) : null}

                            {order.status === 'RECEIVED' ? (
                              <p className="flex items-center gap-1.5 text-sm font-medium text-success-700">
                                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                                Pesanan selesai. Stok {order.productName} sudah bertambah {formatNumber(order.quantity)} {order.unit}.
                              </p>
                            ) : null}

                            {order.status === 'CANCELLED' ? (
                              <p className="flex items-center gap-1.5 text-sm font-medium text-ink-2">
                                <Ban className="h-4 w-4" aria-hidden="true" />
                                Pesanan dibatalkan dan tidak menambah stok. Barang kembali muncul di rekomendasi bila masih perlu dipesan.
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {filteredOrders.length > ORDER_PAGE_SIZE ? (
                  <Card className="px-4 py-3">
                    <Pagination
                      page={safeOrderPage}
                      pageCount={orderPageCount}
                      total={filteredOrders.length}
                      pageSize={ORDER_PAGE_SIZE}
                      onPageChange={setOrderPage}
                    />
                  </Card>
                ) : null}
              </>
            )}

            <InfoNote tone="neutral" icon={<Info className="h-4 w-4" />}>
              <span className="font-semibold text-ink">Alur pesanan:</span> Tim Pengadaan atau Admin Sistem membuat pesanan dari rekomendasi
              (status Menunggu Persetujuan) → Manajer Toko menyetujui atau membatalkan → Tim Pengadaan atau Admin Sistem menandai barang
              diterima, lalu jumlah stok bertambah dan tercatat di riwayat pergerakan stok. Semua data pesanan di sini adalah data contoh
              (simulasi).
            </InfoNote>
          </div>
        )}
      </div>

      {orderDialog ? (
        <CreateOrderDialog
          product={orderDialog.product}
          onClose={() => {
            setOrderDialog(null);
          }}
          onCreated={handleCreated}
        />
      ) : null}

      <ConfirmDialog
        open={cancelTarget !== null}
        onOpenChange={(open) => {
          if (!open && pendingAction) return;
          if (!open) setCancelTarget(null);
        }}
        title="Batalkan pesanan?"
        description={
          cancelTarget ? (
            <>
              Pesanan <span className="font-semibold text-ink tabular">{cancelTarget.orderNumber}</span> untuk{' '}
              <span className="font-semibold text-ink">
                {cancelTarget.productName} ({formatNumber(cancelTarget.quantity)} {cancelTarget.unit})
              </span>{' '}
              akan dibatalkan dan tidak menambah stok. Barang dapat dipesan ulang selama masih masuk rekomendasi.
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Batalkan Pesanan"
        cancelLabel="Kembali"
        tone="danger"
        loading={Boolean(pendingAction && cancelTarget && pendingAction.id === cancelTarget.id && pendingAction.action === 'CANCEL')}
        onConfirm={async () => {
          if (!cancelTarget) return;
          const ok = await runAction(cancelTarget, 'CANCEL', cancelReason);
          if (ok) {
            setCancelTarget(null);
            setCancelReason('');
          }
        }}
      >
        <Field label="Alasan pembatalan" htmlFor="cancel-reason" hint={`Opsional, maksimal 300 karakter. Bila kosong, sistem mencatat "Dibatalkan oleh nama Anda". (${cancelReason.length}/300)`}>
          <textarea
            id="cancel-reason"
            rows={3}
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
            maxLength={300}
            placeholder="Contoh: harga supplier naik / barang sudah tersedia di gudang"
            className="field-input h-auto min-h-[88px] resize-y py-2.5"
            disabled={Boolean(pendingAction)}
          />
        </Field>
      </ConfirmDialog>

      <ConfirmDialog
        open={receiveTarget !== null}
        onOpenChange={(open) => {
          if (!open && pendingAction) return;
          if (!open) setReceiveTarget(null);
        }}
        title="Terima barang dari supplier?"
        description={
          receiveTarget ? (
            <>
              Konfirmasi bahwa <span className="font-semibold text-ink">{formatNumber(receiveTarget.quantity)} {receiveTarget.unit} {receiveTarget.productName}</span>{' '}
              dari <span className="font-semibold text-ink">{receiveTarget.supplierName}</span> telah tiba di gudang.
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Terima Barang & Perbarui Stok"
        cancelLabel="Belum Tiba"
        tone="primary"
        loading={Boolean(pendingAction && receiveTarget && pendingAction.id === receiveTarget.id && pendingAction.action === 'RECEIVE')}
        onConfirm={async () => {
          if (!receiveTarget) return;
          const ok = await runAction(receiveTarget, 'RECEIVE');
          if (ok) setReceiveTarget(null);
        }}
      >
        {receiveTarget ? (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-panel border border-line bg-inset p-3.5 text-center">
              <div>
                <p className="text-2xs font-semibold uppercase tracking-[0.08em] text-ink-3">Stok saat ini</p>
                <p className="mt-1 text-xl font-extrabold text-ink tabular">
                  {formatNumber(receiveTarget.currentStock)} <span className="text-2xs font-semibold text-ink-3">{receiveTarget.unit}</span>
                </p>
              </div>
              <div className="flex flex-col items-center text-success">
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span className="text-2xs font-bold tabular">+{formatNumber(receiveTarget.quantity)}</span>
              </div>
              <div>
                <p className="text-2xs font-semibold uppercase tracking-[0.08em] text-ink-3">Stok setelah diterima</p>
                <p className="mt-1 text-xl font-extrabold text-success-700 tabular">
                  {formatNumber(receiveTarget.currentStock + receiveTarget.quantity)}{' '}
                  <span className="text-2xs font-semibold text-ink-3">{receiveTarget.unit}</span>
                </p>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-ink-2">
              Sistem akan mencatat transaksi <span className="font-semibold text-ink">Pesanan Diterima</span> dengan referensi{' '}
              <span className="font-semibold text-ink tabular">{receiveTarget.orderNumber}</span> dan menandai pesanan sebagai Diterima.
              Tindakan ini tidak dapat dibatalkan.
            </p>
          </div>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                            Dialog buat pesanan                             */
/* -------------------------------------------------------------------------- */

function CreateOrderDialog({
  product,
  onClose,
  onCreated,
}: {
  product: RecommendationDTO;
  onClose: () => void;
  onCreated: (order: PurchaseOrderDTO, message: string) => Promise<void>;
}) {
  const [quantity, setQuantity] = useState(String(product.recommendedQty));
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const numericQty = Number(quantity);
  const previewQty = Number.isFinite(numericQty) && numericQty > 0 ? Math.floor(numericQty) : 0;
  const estimatedTotal = previewQty * product.price;

  function clearError(key: string) {
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  async function handleSubmit() {
    if (submitting) return;
    setFormError(null);
    const parsed = createOrderSchema.safeParse({ productId: product.productId, quantity, notes });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const result = await apiFetch<{ order: PurchaseOrderDTO; message: string }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      await onCreated(result.order, result.message);
    } catch (error) {
      const message = getErrorMessage(error);
      if (error instanceof ApiClientError && error.fields) setErrors(error.fields);
      setFormError(message);
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open && !submitting) onClose();
      }}
      title="Buat Pesanan Baru"
      description="Pesanan diajukan ke Manajer Toko untuk disetujui sebelum dikirim supplier."
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Batal
          </Button>
          <Button onClick={() => void handleSubmit()} loading={submitting}>
            {!submitting ? <ShoppingBag className="h-4 w-4" aria-hidden="true" /> : null}
            Kirim Pesanan
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormError message={formError} />

        <div className="rounded-panel border border-line bg-inset/70 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-base font-bold text-ink">{product.name}</p>
              <p className="mt-0.5 text-xs text-ink-2">
                {product.sku} · {product.categoryName}
              </p>
            </div>
            <UrgencyBadge urgency={product.urgency} label={product.urgencyLabel} />
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <div>
              <dt className="text-2xs text-ink-3">Supplier</dt>
              <dd className="font-semibold text-ink">
                {product.supplierName} <span className="font-normal text-ink-2">({product.supplierLeadTime} hari)</span>
              </dd>
            </div>
            <div>
              <dt className="text-2xs text-ink-3">Stok saat ini / minimum</dt>
              <dd className="font-semibold text-ink tabular">
                {formatNumber(product.currentStock)} / {formatNumber(product.minStock)} {product.unit}
              </dd>
            </div>
            <div>
              <dt className="text-2xs text-ink-3">Proyeksi kebutuhan 30 hari</dt>
              <dd className="font-semibold text-ink tabular">
                {formatNumber(product.predicted30)} {product.unit}
              </dd>
            </div>
            <div>
              <dt className="text-2xs text-ink-3">Harga satuan</dt>
              <dd className="font-semibold text-ink tabular">
                {formatCurrency(product.price)} / {product.unit}
              </dd>
            </div>
          </dl>
        </div>

        <Field
          label={`Jumlah pesanan (${product.unit})`}
          htmlFor="order-quantity"
          error={errors.quantity}
          required
          hint={
            <>
              Saran sistem: <span className="font-semibold text-ink tabular">{formatNumber(product.recommendedQty)} {product.unit}</span>. Anda
              dapat menyesuaikan jumlah sesuai kapasitas gudang. Minimal 1.
            </>
          }
        >
          <div className="relative">
            <input
              id="order-quantity"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={quantity}
              onChange={(event) => {
                setQuantity(event.target.value);
                clearError('quantity');
                clearError('productId');
              }}
              aria-invalid={Boolean(errors.quantity)}
              className="field-input pr-16 tabular"
              disabled={submitting}
            />
            <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-3">{product.unit}</span>
          </div>
          {String(product.recommendedQty) !== quantity ? (
            <button
              type="button"
              onClick={() => {
                setQuantity(String(product.recommendedQty));
                clearError('quantity');
              }}
              className="mt-1 w-fit text-xs font-semibold text-primary hover:underline"
              disabled={submitting}
            >
              Kembalikan ke saran sistem ({formatNumber(product.recommendedQty)} {product.unit})
            </button>
          ) : null}
        </Field>

        <Field label="Catatan untuk supplier / manajer" htmlFor="order-notes" error={errors.notes} hint={`Opsional, maksimal 300 karakter. (${notes.length}/300)`}>
          <textarea
            id="order-notes"
            rows={3}
            value={notes}
            onChange={(event) => {
              setNotes(event.target.value);
              clearError('notes');
            }}
            maxLength={300}
            placeholder="Contoh: kirim bertahap, prioritas untuk rak promo"
            className="field-input h-auto min-h-[88px] resize-y py-2.5"
            disabled={submitting}
          />
        </Field>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-panel border border-primary-100 bg-primary-50 px-4 py-3.5">
          <div>
            <p className="text-xs font-semibold text-primary-700">Estimasi total pesanan</p>
            <p className="text-2xs text-primary-700/70 tabular">
              {formatNumber(previewQty)} {product.unit} × {formatCurrency(product.price)}
            </p>
          </div>
          <p className="text-xl font-extrabold tracking-[-0.02em] text-primary-700 tabular">{formatCurrency(estimatedTotal)}</p>
        </div>

        <InfoNote tone="info" icon={<Info className="h-4 w-4" />}>
          Setelah dikirim, pesanan berstatus <span className="font-semibold">Menunggu Persetujuan</span>. Stok belum bertambah sampai
          Manajer Toko menyetujui dan barang ditandai diterima.
        </InfoNote>
      </div>
    </Modal>
  );
}
