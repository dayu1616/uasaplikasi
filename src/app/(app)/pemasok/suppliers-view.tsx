'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Boxes,
  ChevronRight,
  Clock,
  Info,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  Search,
  Truck,
  UserRound,
} from 'lucide-react';
import { cn, formatCurrency, formatDateOnly, formatDecimal, formatNumber } from '@/lib/utils';
import type { PurchaseOrderStatus, SupplierOverviewDTO, SuppliersPageData } from '@/types/stoqo';
import { PageHeader, StatCard, EmptyState, InfoNote } from '@/components/ui/misc';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Badge, OrderStatusBadge, StockStatusBadge, type BadgeTone } from '@/components/ui/badge';
import { Button, buttonStyles } from '@/components/ui/button';
import { Drawer } from '@/components/ui/modal';

type OrderFilter = 'ALL' | 'ACTIVE' | 'SUBMITTED' | 'RECEIVED';

const ORDER_FILTER_OPTIONS: { value: OrderFilter; label: string }[] = [
  { value: 'ALL', label: 'Semua pemasok' },
  { value: 'ACTIVE', label: 'Punya pesanan aktif' },
  { value: 'SUBMITTED', label: 'Ada pesanan menunggu persetujuan' },
  { value: 'RECEIVED', label: 'Pernah mengirim' },
];

const ORDER_SHORT: Record<PurchaseOrderStatus, { label: string; tone: BadgeTone }> = {
  SUBMITTED: { label: 'Menunggu', tone: 'warning' },
  APPROVED: { label: 'Disetujui', tone: 'accent' },
  RECEIVED: { label: 'Diterima', tone: 'success' },
  CANCELLED: { label: 'Dibatalkan', tone: 'neutral' },
};
const ORDER_KEYS: PurchaseOrderStatus[] = ['SUBMITTED', 'APPROVED', 'RECEIVED', 'CANCELLED'];

function matchesOrderFilter(supplier: SupplierOverviewDTO, filter: OrderFilter): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'ACTIVE') return supplier.activeOrders.length > 0;
  if (filter === 'SUBMITTED') return supplier.statusCounts.SUBMITTED > 0;
  return supplier.statusCounts.RECEIVED > 0;
}

function OrderCountChips({ supplier }: { supplier: SupplierOverviewDTO }) {
  const visible = ORDER_KEYS.filter((key) => supplier.statusCounts[key] > 0);
  if (visible.length === 0) return <span className="text-xs text-ink-3">Belum ada pesanan</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {visible.map((key) => (
        <Badge key={key} tone={ORDER_SHORT[key].tone}>
          {ORDER_SHORT[key].label} {supplier.statusCounts[key]}
        </Badge>
      ))}
    </span>
  );
}

export function SuppliersView({ data }: { data: SuppliersPageData }) {
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('ALL');
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selected = data.suppliers.find((supplier) => supplier.id === selectedId) ?? null;
  const filtersActive = search.trim() !== '' || city !== 'ALL' || orderFilter !== 'ALL';

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return data.suppliers.filter((supplier) => {
      if (city !== 'ALL' && supplier.city !== city) return false;
      if (!matchesOrderFilter(supplier, orderFilter)) return false;
      if (!query) return true;
      const haystack = `${supplier.name} ${supplier.code} ${supplier.city} ${supplier.contactName} ${supplier.products
        .map((product) => `${product.name} ${product.sku}`)
        .join(' ')}`.toLowerCase();
      return haystack.includes(query);
    });
  }, [data.suppliers, search, city, orderFilter]);

  function resetFilters() {
    setSearch('');
    setCity('ALL');
    setOrderFilter('ALL');
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={
          <>
            <Truck className="h-4 w-4" aria-hidden="true" />
            Manajemen pemasok · data contoh
          </>
        }
        title="Pemasok"
        description="Pantau pemasok Carrefour: produk yang dipasok, waktu pengiriman, status pesanan, dan riwayat pengiriman."
        actions={
          <Link href="/barang" className={buttonStyles({ variant: 'secondary' })}>
            <Boxes className="h-4 w-4" aria-hidden="true" />
            Lihat Data Barang
          </Link>
        }
      />

      <section aria-label="Ringkasan pemasok" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Pemasok"
          value={formatNumber(data.summary.supplierCount)}
          hint={`${data.summary.supplierCount} mitra pemasok di ${data.cities.length} kota`}
          icon={<Truck className="h-5 w-5" />}
          tone="primary"
        />
        <StatCard
          label="Produk Terpasok"
          value={formatNumber(data.summary.productCount)}
          hint="SKU yang dipasok oleh pemasok terdaftar"
          icon={<Boxes className="h-5 w-5" />}
          tone="accent"
        />
        <StatCard
          label="Rata-rata Waktu Kirim"
          value={
            <>
              {formatDecimal(data.summary.averageLeadTime, 1)} <span className="text-md font-semibold text-ink-3">hari</span>
            </>
          }
          hint="Waktu kirim yang tercatat untuk setiap pemasok"
          icon={<Clock className="h-5 w-5" />}
          tone="primary"
        />
        <StatCard
          label="Pesanan Aktif"
          value={formatNumber(data.summary.activeOrderCount)}
          hint={`${data.summary.receivedOrderCount} pengiriman sudah diterima`}
          icon={<ClipboardIcon />}
          tone={data.summary.activeOrderCount > 0 ? 'warning' : 'success'}
        />
      </section>

      <InfoNote tone="neutral" icon={<Info className="h-4 w-4" />}>
        <span className="font-semibold text-ink">Tentang halaman ini:</span> data pemasok, produk, dan pesanan berasal dari data contoh
        (simulasi) di database. Halaman ini adalah ringkasan baca-saja; pembuatan, persetujuan, dan penerimaan pesanan dilakukan di halaman{' '}
        <Link href="/pemesanan" className="font-semibold text-primary hover:underline">
          Pemesanan
        </Link>
        .
      </InfoNote>

      <Card>
        <CardHeader
          title="Daftar Pemasok"
          description={
            filtersActive
              ? `Menampilkan ${filtered.length} dari ${data.suppliers.length} pemasok`
              : `${data.suppliers.length} pemasok terdaftar, diurutkan berdasarkan nama`
          }
          action={
            filtersActive ? (
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Reset filter
              </Button>
            ) : null
          }
        />
        <CardBody className="flex flex-col gap-4 pt-4">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-end">
            <div className="relative min-w-0 flex-1">
              <label htmlFor="supplier-search" className="sr-only">
                Cari pemasok atau produk
              </label>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
              <input
                id="supplier-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama pemasok, kota, kontak, atau produk…"
                className="field-input pl-10"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:flex">
              <div>
                <label htmlFor="supplier-city" className="sr-only">
                  Filter kota
                </label>
                <select
                  id="supplier-city"
                  value={city}
                  onChange={(event) => setCity(event.target.value)}
                  className="field-input sm:w-full xl:w-[176px]"
                >
                  <option value="ALL">Semua kota</option>
                  {data.cities.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="supplier-order-filter" className="sr-only">
                  Filter status pesanan
                </label>
                <select
                  id="supplier-order-filter"
                  value={orderFilter}
                  onChange={(event) => setOrderFilter(event.target.value as OrderFilter)}
                  className="field-input sm:w-full xl:w-[270px]"
                >
                  {ORDER_FILTER_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<Search className="h-6 w-6" />}
              title="Pemasok tidak ditemukan"
              description="Tidak ada pemasok yang cocok dengan pencarian atau filter yang dipilih."
              action={
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Reset filter
                </Button>
              }
              className="py-10"
            />
          ) : (
            <div className="overflow-x-auto rounded-panel border border-line">
              <table className="w-full min-w-[940px] border-collapse text-left text-sm">
                <thead className="bg-inset/80 text-xs font-semibold uppercase tracking-[0.06em] text-ink-3">
                  <tr>
                    <th scope="col" className="px-4 py-3">Pemasok</th>
                    <th scope="col" className="px-4 py-3">Produk yang disediakan</th>
                    <th scope="col" className="px-4 py-3">Waktu kirim</th>
                    <th scope="col" className="px-4 py-3">Status pesanan</th>
                    <th scope="col" className="px-4 py-3">Pengiriman terakhir</th>
                    <th scope="col" className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line bg-white">
                  {filtered.map((supplier) => (
                    <tr key={supplier.id} className="align-top transition-colors hover:bg-inset/60">
                      <td className="px-4 py-3.5">
                        <p className="text-base font-bold text-ink">{supplier.name}</p>
                        <p className="mt-0.5 text-xs text-ink-2">
                          {supplier.code} · {supplier.city}
                        </p>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-3">
                          <UserRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {supplier.contactName}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-ink">
                          {supplier.productCount} <span className="font-normal text-ink-2">produk</span>
                        </p>
                        <p className="mt-0.5 line-clamp-2 max-w-[220px] text-xs leading-relaxed text-ink-2">
                          {supplier.products.length > 0
                            ? supplier.products.slice(0, 3).map((product) => product.name).join(', ') +
                              (supplier.products.length > 3 ? `, +${supplier.products.length - 3} lainnya` : '')
                            : 'Belum ada produk'}
                        </p>
                        {supplier.lowStockCount > 0 ? (
                          <p className="mt-1 text-xs font-semibold text-warning">{supplier.lowStockCount} produk stoknya menipis</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-ink tabular">
                          {supplier.leadTimeDays} <span className="font-normal text-ink-2">hari</span>
                        </p>
                        <p className="mt-0.5 text-xs text-ink-2">
                          {supplier.averageDeliveryDays !== null
                            ? `Rata-rata aktual ${formatDecimal(supplier.averageDeliveryDays, 1)} hari`
                            : 'Belum ada pengiriman diterima'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <OrderCountChips supplier={supplier} />
                        {supplier.activeOrders.length > 0 ? (
                          <p className="mt-1.5 text-xs font-semibold text-primary-700">{supplier.activeOrders.length} pesanan sedang berjalan</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5">
                        {supplier.lastDelivery ? (
                          <>
                            <p className="font-semibold text-ink">{supplier.lastDelivery.orderNumber}</p>
                            <p className="mt-0.5 line-clamp-1 max-w-[190px] text-xs text-ink-2">{supplier.lastDelivery.productName}</p>
                            <p className="mt-0.5 text-xs text-ink-3">
                              Diterima {formatDateOnly(supplier.lastDelivery.receivedAt)}
                              {supplier.lastDelivery.deliveryDays !== null ? ` · ${supplier.lastDelivery.deliveryDays} hari` : ''}
                            </p>
                          </>
                        ) : (
                          <span className="text-xs text-ink-3">Belum ada pengiriman diterima</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setSelectedId(supplier.id)}
                          aria-label={`Lihat detail ${supplier.name}`}
                        >
                          Detail
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      <p className="flex items-start gap-2 rounded-panel border border-line bg-surface/70 px-4 py-3 text-xs leading-relaxed text-ink-3">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          Waktu kirim adalah lead time yang tercatat untuk pemasok. Rata-rata aktual dihitung dari selisih tanggal persetujuan dan penerimaan
          pesanan yang berstatus Diterima. Seluruh data merupakan data contoh (simulasi).
        </span>
      </p>

      <Drawer
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
        title={selected?.name ?? 'Detail Pemasok'}
        description={selected ? `${selected.code} · ${selected.city} · Waktu kirim ${selected.leadTimeDays} hari` : undefined}
        widthClassName="sm:max-w-[640px]"
        footer={
          selected ? (
            <>
              <Link href="/barang" className={buttonStyles({ variant: 'secondary', size: 'sm' })}>
                <Boxes className="h-4 w-4" aria-hidden="true" />
                Lihat Data Barang
              </Link>
              <Link href="/pemesanan?tab=pesanan" className={buttonStyles({ size: 'sm' })}>
                Buka Pemesanan
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </>
          ) : null
        }
      >
        {selected ? (
          <div className="flex flex-col gap-5">
            <section aria-label="Kontak pemasok" className="rounded-panel border border-line bg-inset/50 p-4">
              <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-semibold text-ink-3">Nama pemasok</dt>
                  <dd className="mt-0.5 font-bold text-ink">{selected.name}</dd>
                  <dd className="text-xs text-ink-2">Kode {selected.code}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-ink-3">Narahubung</dt>
                  <dd className="mt-0.5 flex items-center gap-1.5 font-semibold text-ink">
                    <UserRound className="h-4 w-4 text-ink-3" aria-hidden="true" />
                    {selected.contactName}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-ink-3">Email</dt>
                  <dd className="mt-0.5 flex items-center gap-1.5 break-all text-ink">
                    <Mail className="h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
                    <a href={`mailto:${selected.email}`} className="font-semibold text-primary hover:underline">
                      {selected.email}
                    </a>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-ink-3">Telepon</dt>
                  <dd className="mt-0.5 flex items-center gap-1.5 font-semibold text-ink tabular">
                    <Phone className="h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
                    <a href={`tel:${selected.phone}`} className="hover:text-primary hover:underline">
                      {selected.phone}
                    </a>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-ink-3">Kota</dt>
                  <dd className="mt-0.5 flex items-center gap-1.5 font-semibold text-ink">
                    <MapPin className="h-4 w-4 text-ink-3" aria-hidden="true" />
                    {selected.city}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-ink-3">Waktu kirim</dt>
                  <dd className="mt-0.5 flex items-center gap-1.5 font-semibold text-ink">
                    <Clock className="h-4 w-4 text-ink-3" aria-hidden="true" />
                    {selected.leadTimeDays} hari
                    {selected.averageDeliveryDays !== null ? (
                      <span className="font-normal text-ink-2">(aktual {formatDecimal(selected.averageDeliveryDays, 1)} hari)</span>
                    ) : null}
                  </dd>
                </div>
              </dl>
            </section>

            <section aria-label="Metrik pemasok" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-panel border border-line bg-white px-3.5 py-3">
                <p className="text-xs font-semibold text-ink-2">Produk</p>
                <p className="mt-1 text-lg font-extrabold text-ink tabular">{formatNumber(selected.productCount)}</p>
              </div>
              <div className="rounded-panel border border-line bg-white px-3.5 py-3">
                <p className="text-xs font-semibold text-ink-2">Total stok</p>
                <p className="mt-1 text-lg font-extrabold text-ink tabular">
                  {formatNumber(selected.totalStock)} <span className="text-xs font-semibold text-ink-3">unit</span>
                </p>
              </div>
              <div className="rounded-panel border border-line bg-white px-3.5 py-3">
                <p className="text-xs font-semibold text-ink-2">Nilai stok</p>
                <p className="mt-1 text-lg font-extrabold text-ink tabular" title={formatCurrency(selected.stockValue)}>
                  {formatCurrency(selected.stockValue, true)}
                </p>
              </div>
              <div className="rounded-panel border border-line bg-white px-3.5 py-3">
                <p className="text-xs font-semibold text-ink-2">Pesanan aktif</p>
                <p className="mt-1 text-lg font-extrabold text-ink tabular">{formatNumber(selected.activeOrders.length)}</p>
              </div>
            </section>

            <section aria-label="Produk yang disediakan">
              <h3 className="text-sm font-bold text-ink">Produk yang disediakan</h3>
              <p className="mt-0.5 text-xs text-ink-2">Klik produk untuk membuka detail dan riwayat stoknya di Data Barang.</p>
              {selected.products.length === 0 ? (
                <EmptyState title="Belum ada produk" description="Pemasok ini belum memiliki produk terdaftar." className="py-6" />
              ) : (
                <ul className="mt-2.5 divide-y divide-line overflow-hidden rounded-panel border border-line">
                  {selected.products.map((product) => (
                    <li key={product.id}>
                      <Link
                        href={`/barang?produk=${product.id}`}
                        className="group flex items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-inset focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/30"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-ink transition-colors group-hover:text-primary">{product.name}</p>
                          <p className="mt-0.5 truncate text-xs text-ink-2">
                            {product.sku} · {product.categoryName} · {formatCurrency(product.price)}/{product.unit}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-bold text-ink tabular">
                            {formatNumber(product.quantity)} <span className="text-2xs font-semibold text-ink-3">{product.unit}</span>
                          </p>
                          <p className="text-2xs text-ink-3 tabular">min {formatNumber(product.minStock)}</p>
                        </div>
                        <StockStatusBadge status={product.status} className="hidden shrink-0 sm:inline-flex" />
                        <ChevronRight className="h-4 w-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-label="Status pesanan">
              <h3 className="text-sm font-bold text-ink">Status pesanan</h3>
              <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {ORDER_KEYS.map((key) => (
                  <div key={key} className="rounded-panel border border-line bg-white px-3.5 py-2.5">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-2">
                      <span className={cn('h-2 w-2 rounded-full', ORDER_SHORT[key].tone === 'warning' ? 'bg-warning-bright' : ORDER_SHORT[key].tone === 'accent' ? 'bg-accent' : ORDER_SHORT[key].tone === 'success' ? 'bg-success' : 'bg-ink-3')} aria-hidden="true" />
                      {key === 'SUBMITTED' ? 'Menunggu' : ORDER_SHORT[key].label}
                    </p>
                    <p className="mt-1 text-lg font-extrabold text-ink tabular">{formatNumber(selected.statusCounts[key])}</p>
                  </div>
                ))}
              </div>
            </section>

            <section aria-label="Riwayat pengiriman">
              <h3 className="text-sm font-bold text-ink">Riwayat pengiriman &amp; pesanan</h3>
              <p className="mt-0.5 text-xs text-ink-2">Pesanan terbaru untuk pemasok ini, diurutkan dari yang paling baru.</p>
              {selected.orders.length === 0 ? (
                <EmptyState title="Belum ada pesanan" description="Belum ada riwayat pesanan atau pengiriman untuk pemasok ini." className="py-6" />
              ) : (
                <ul className="mt-2.5 flex flex-col gap-2.5">
                  {selected.orders.map((order) => (
                    <li key={order.id}>
                      <Link
                        href={`/pemesanan?tab=pesanan&order=${order.id}`}
                        className="group block rounded-panel border border-line bg-white px-3.5 py-3 transition-all hover:-translate-y-0.5 hover:border-line-strong hover:shadow-popover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                        aria-label={`Lihat pesanan ${order.orderNumber} di halaman Pemesanan`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-ink transition-colors group-hover:text-primary">{order.orderNumber}</p>
                            <p className="mt-0.5 text-xs text-ink-2">
                              {order.productName} · {formatNumber(order.quantity)} {order.unit} · {formatCurrency(order.estimatedTotal, true)}
                            </p>
                          </div>
                          <OrderStatusBadge status={order.status} className="shrink-0" />
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
                          <span>Dibuat {formatDateOnly(order.createdAt)}</span>
                          {order.approvedAt ? <span>Disetujui {formatDateOnly(order.approvedAt)}</span> : null}
                          {order.receivedAt ? (
                            <span className="font-semibold text-success-700">
                              Diterima {formatDateOnly(order.receivedAt)}
                              {order.deliveryDays !== null ? ` (${order.deliveryDays} hari)` : ''}
                            </span>
                          ) : null}
                          {order.cancelledAt ? <span>Dibatalkan {formatDateOnly(order.cancelledAt)}</span> : null}
                        </div>
                        {order.cancelReason ? <p className="mt-1 text-xs leading-relaxed text-ink-3">Alasan batal: {order.cancelReason}</p> : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}

function ClipboardIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
      <rect x="8" y="2" width="8" height="4" rx="1" />
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
      <path d="M9 12h6" />
      <path d="M9 16h6" />
    </svg>
  );
}
