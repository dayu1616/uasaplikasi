'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Boxes,
  Building2,
  Calculator,
  ChevronRight,
  CircleCheck,
  Info,
  Layers,
  MapPin,
  RotateCcw,
  Search,
  Store,
  TriangleAlert,
} from 'lucide-react';
import { cn, formatCurrency, formatNumber } from '@/lib/utils';
import type { StockStatusKey } from '@/lib/utils';
import type { StoresPageData, StoreStockRowDTO } from '@/types/stoqo';
import { PageHeader, StatCard, EmptyState, InfoNote } from '@/components/ui/misc';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Badge, StockStatusBadge } from '@/components/ui/badge';
import { Button, buttonStyles } from '@/components/ui/button';

type StoreStatusFilter = 'ALL' | 'MENIPIS' | 'AMAN' | 'HAMPIR_HABIS' | 'HABIS' | 'MENUMPUK' | 'KEDALUWARSA';

const STATUS_FILTER_OPTIONS: { value: StoreStatusFilter; label: string }[] = [
  { value: 'ALL', label: 'Semua status' },
  { value: 'MENIPIS', label: 'Stok menipis / habis' },
  { value: 'AMAN', label: 'Stok aman' },
  { value: 'HAMPIR_HABIS', label: 'Hampir habis' },
  { value: 'HABIS', label: 'Stok habis' },
  { value: 'MENUMPUK', label: 'Menumpuk' },
  { value: 'KEDALUWARSA', label: 'Kedaluwarsa' },
];

function matchesStatusFilter(row: StoreStockRowDTO, filter: StoreStatusFilter): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'MENIPIS') return row.status === 'HAMPIR_HABIS' || row.status === 'HABIS';
  return row.status === filter;
}

/** Nama pendek gerai untuk judul kolom, mis. "Carrefour BSD City" → "BSD City". */
function shortStoreName(name: string): string {
  return name.replace(/^Carrefour\s+/i, '');
}

const STATUS_DOT: Record<StockStatusKey, string> = {
  AMAN: 'bg-success',
  HAMPIR_HABIS: 'bg-warning-bright',
  HABIS: 'bg-danger',
  MENUMPUK: 'bg-primary',
  KEDALUWARSA: 'bg-ink-3',
};

export function StoresView({ data }: { data: StoresPageData }) {
  const [selectedStoreId, setSelectedStoreId] = useState<string>(() => data.stores[0]?.id ?? '');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StoreStatusFilter>('ALL');

  const selectedStore = data.stores.find((store) => store.id === selectedStoreId) ?? data.stores[0] ?? null;
  const filtersActive = search.trim() !== '' || statusFilter !== 'ALL';
  const query = search.trim().toLowerCase();

  const filteredStocks = useMemo(() => {
    if (!selectedStore) return [];
    return selectedStore.stocks.filter((row) => {
      if (!matchesStatusFilter(row, statusFilter)) return false;
      if (!query) return true;
      return `${row.name} ${row.sku} ${row.categoryName}`.toLowerCase().includes(query);
    });
  }, [selectedStore, statusFilter, query]);

  const filteredComparison = useMemo(() => {
    if (!query) return data.comparison;
    return data.comparison.filter((row) =>
      `${row.name} ${row.sku} ${row.categoryName}`.toLowerCase().includes(query)
    );
  }, [data.comparison, query]);

  function resetFilters() {
    setSearch('');
    setStatusFilter('ALL');
  }

  const storeTypeSummary = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of data.stores) counts.set(item.type, (counts.get(item.type) ?? 0) + 1);
    return Array.from(counts.entries())
      .map(([type, count]) => `${count} ${type}`)
      .join(' · ');
  }, [data.stores]);

  const lowStockStoreCount = data.stores.filter((item) => item.lowStockCount > 0).length;
  const totalLowStockSkus = data.stores.reduce((sum, item) => sum + item.lowStockCount, 0);
  const mainStore = data.stores.find((item) => item.isMain) ?? null;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={
          <>
            <Store className="h-4 w-4" aria-hidden="true" />
            Persediaan multi-gerai · data simulasi
          </>
        }
        title="Stok per Gerai"
        description="Pantau sebaran stok setiap gerai Carrefour: pilih gerai untuk melihat stok per barang, bandingkan antar gerai, dan temukan barang yang perlu segera diisi ulang."
        actions={
          <Link href="/barang" className={buttonStyles({ variant: 'secondary' })}>
            <Boxes className="h-4 w-4" aria-hidden="true" />
            Lihat Data Barang
          </Link>
        }
      />

      <section aria-label="Ringkasan gerai" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Gerai"
          value={formatNumber(data.stores.length)}
          hint={storeTypeSummary || 'Belum ada gerai terdaftar'}
          icon={<Building2 className="h-5 w-5" />}
          tone="primary"
        />
        <StatCard
          label="Total Stok Semua Gerai"
          value={
            <>
              {formatNumber(data.totalInventory)} <span className="text-md font-semibold text-ink-3">unit</span>
            </>
          }
          hint="Sama dengan total stok di halaman Data Barang"
          icon={<Layers className="h-5 w-5" />}
          tone="accent"
        />
        <StatCard
          label="Produk Terpantau"
          value={formatNumber(data.totalProducts)}
          hint={`${data.stores.length} gerai × ${data.totalProducts} SKU`}
          icon={<Boxes className="h-5 w-5" />}
          tone="primary"
        />
        <StatCard
          label="Gerai Perlu Perhatian"
          value={formatNumber(lowStockStoreCount)}
          hint={
            totalLowStockSkus > 0
              ? `${formatNumber(totalLowStockSkus)} SKU menipis atau habis di seluruh gerai`
              : 'Tidak ada SKU yang menipis atau habis'
          }
          icon={lowStockStoreCount > 0 ? <TriangleAlert className="h-5 w-5" /> : <CircleCheck className="h-5 w-5" />}
          tone={lowStockStoreCount > 0 ? 'warning' : 'success'}
        />
      </section>

      <InfoNote tone="neutral" icon={<Info className="h-4 w-4" />}>
        <span className="font-semibold text-ink">Tentang data gerai:</span> daftar gerai dan sebaran stoknya adalah{' '}
        <span className="font-semibold text-ink">data simulasi</span> untuk memperlihatkan pemantauan multi-gerai. Jumlah stok seluruh gerai
        selalu disamakan dengan total persediaan di Data Barang
        {mainStore ? (
          <>
            ; selisih stok tercatat otomatis dibebankan ke gerai utama <span className="font-semibold text-ink">{mainStore.name}</span>.
          </>
        ) : (
          '.'
        )}
      </InfoNote>

      {data.stores.length === 0 || !selectedStore ? (
        <Card>
          <EmptyState
            icon={<Store className="h-6 w-6" />}
            title="Belum ada data gerai"
            description="Data gerai simulasi belum tersedia. Jalankan ulang seed database untuk membuat contoh gerai dan sebaran stoknya."
            className="py-14"
          />
        </Card>
      ) : (
        <>
          <section aria-label="Pilih gerai">
            <div className="mb-2.5 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold tracking-[-0.01em] text-ink">Pilih Gerai</h2>
                <p className="mt-0.5 text-sm text-ink-2">Klik kartu gerai untuk melihat rincian stoknya.</p>
              </div>
              <p className="text-xs text-ink-3" role="status" aria-live="polite">
                Menampilkan: <span className="font-semibold text-ink-2">{selectedStore.name}</span>
              </p>
            </div>
            <div role="group" aria-label="Daftar gerai" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {data.stores.map((store) => {
                const active = store.id === selectedStore.id;
                return (
                  <button
                    key={store.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedStoreId(store.id)}
                    className={cn(
                      'group flex min-w-0 flex-col rounded-card border bg-surface p-4 text-left shadow-card transition-all duration-150 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/30',
                      active
                        ? 'border-primary bg-primary-50/60 ring-2 ring-primary/25'
                        : 'border-line hover:-translate-y-0.5 hover:border-line-strong hover:shadow-popover'
                    )}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-2xs font-bold uppercase tracking-[0.08em] text-ink-3">{store.code}</span>
                      {store.isMain ? (
                        <span className="shrink-0 rounded-pill bg-primary px-2 py-0.5 text-[10px] font-bold leading-4 text-white">Utama</span>
                      ) : active ? (
                        <CircleCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      ) : null}
                    </span>
                    <span className={cn('mt-1.5 line-clamp-2 text-sm font-bold leading-snug', active ? 'text-primary-700' : 'text-ink')}>
                      {store.name}
                    </span>
                    <span className="mt-1 flex items-center gap-1 text-xs text-ink-2">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden="true" />
                      <span className="truncate">{store.city}</span>
                      <span className="text-ink-3" aria-hidden="true">
                        ·
                      </span>
                      <span className="truncate">{store.type}</span>
                    </span>
                    <span className="mt-3 flex items-end justify-between gap-2 border-t border-line/80 pt-2.5">
                      <span className="min-w-0">
                        <span className="block text-2xs font-semibold text-ink-3">Total stok</span>
                        <span className="block truncate text-base font-extrabold tracking-[-0.02em] text-ink tabular">
                          {formatNumber(store.totalUnits)} <span className="text-2xs font-semibold text-ink-3">unit</span>
                        </span>
                      </span>
                      {store.lowStockCount > 0 ? (
                        <span className="shrink-0 rounded-pill border border-warning-line bg-warning-soft px-2 py-0.5 text-2xs font-bold text-warning-700">
                          {store.lowStockCount} perlu diisi
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-pill border border-success-line bg-success-soft px-2 py-0.5 text-2xs font-bold text-success-700">
                          Stok aman
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <Card>
            <CardHeader
              title={
                <span className="flex flex-wrap items-center gap-2">
                  {selectedStore.name}
                  {selectedStore.isMain ? <Badge tone="primary">Gerai Utama</Badge> : null}
                  <Badge tone="neutral">{selectedStore.type}</Badge>
                </span>
              }
              description={
                <span className="flex items-start gap-1.5">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden="true" />
                  {selectedStore.address}
                </span>
              }
              action={
                <Link href="/gerai" className={buttonStyles({ variant: 'ghost', size: 'sm' })} onClick={() => setSelectedStoreId(data.stores[0]?.id ?? '')}>
                  Kembali ke gerai utama
                </Link>
              }
            />
            <CardBody className="flex flex-col gap-4 pt-4">
              <section aria-label={`Ringkasan ${selectedStore.name}`} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-panel border border-line bg-inset/60 px-4 py-3">
                  <p className="text-xs font-semibold text-ink-2">Total unit di gerai</p>
                  <p className="mt-1 text-2xl font-extrabold tracking-[-0.02em] text-ink tabular">
                    {formatNumber(selectedStore.totalUnits)}
                  </p>
                  <p className="mt-0.5 text-2xs text-ink-3">
                    {data.totalInventory > 0 ? `${Math.round((selectedStore.totalUnits / data.totalInventory) * 100)}% dari total seluruh gerai` : '—'}
                  </p>
                </div>
                <div className="rounded-panel border border-line bg-white px-4 py-3">
                  <p className="text-xs font-semibold text-ink-2">SKU tersedia</p>
                  <p className="mt-1 text-2xl font-extrabold tracking-[-0.02em] text-ink tabular">
                    {formatNumber(selectedStore.skuCount)} <span className="text-sm font-semibold text-ink-3">/ {data.totalProducts}</span>
                  </p>
                  <p className="mt-0.5 text-2xs text-ink-3">Produk dengan stok lebih dari 0</p>
                </div>
                <div className="rounded-panel border border-line bg-white px-4 py-3">
                  <p className="text-xs font-semibold text-ink-2">Perlu diisi ulang</p>
                  <p
                    className={cn(
                      'mt-1 text-2xl font-extrabold tracking-[-0.02em] tabular',
                      selectedStore.lowStockCount > 0 ? 'text-warning' : 'text-success'
                    )}
                  >
                    {formatNumber(selectedStore.lowStockCount)} <span className="text-sm font-semibold text-ink-3">SKU</span>
                  </p>
                  <p className="mt-0.5 text-2xs text-ink-3">
                    {selectedStore.outOfStockCount > 0
                      ? `${selectedStore.outOfStockCount} di antaranya habis`
                      : 'Hampir habis atau sudah habis'}
                  </p>
                </div>
                <div className="rounded-panel border border-line bg-white px-4 py-3">
                  <p className="text-xs font-semibold text-ink-2">Nilai stok gerai</p>
                  <p
                    className="mt-1 text-2xl font-extrabold tracking-[-0.02em] text-ink tabular"
                    title={formatCurrency(selectedStore.stockValue)}
                  >
                    {formatCurrency(selectedStore.stockValue, true)}
                  </p>
                  <p className="mt-0.5 text-2xs text-ink-3">Harga jual × jumlah stok gerai</p>
                </div>
              </section>

              <div className="flex flex-col gap-3 xl:flex-row xl:items-end">
                <div className="relative min-w-0 flex-1">
                  <label htmlFor="store-stock-search" className="sr-only">
                    Cari produk di gerai ini
                  </label>
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
                  <input
                    id="store-stock-search"
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Cari nama barang, SKU, atau kategori…"
                    className="field-input pl-10"
                  />
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div>
                    <label htmlFor="store-stock-status" className="sr-only">
                      Filter status stok
                    </label>
                    <select
                      id="store-stock-status"
                      value={statusFilter}
                      onChange={(event) => setStatusFilter(event.target.value as StoreStatusFilter)}
                      className="field-input sm:w-[236px]"
                    >
                      {STATUS_FILTER_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {filtersActive ? (
                    <Button variant="secondary" onClick={resetFilters}>
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      Reset filter
                    </Button>
                  ) : null}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs text-ink-2" role="status" aria-live="polite">
                  Menampilkan <span className="font-bold text-ink">{filteredStocks.length}</span> dari {selectedStore.stocks.length} barang di{' '}
                  {selectedStore.name}
                  {statusFilter !== 'ALL' ? ` · filter: ${STATUS_FILTER_OPTIONS.find((option) => option.value === statusFilter)?.label ?? ''}` : ''}
                </p>
                {filteredStocks.length === 0 ? (
                  <EmptyState
                    icon={<Search className="h-6 w-6" />}
                    title="Barang tidak ditemukan"
                    description="Tidak ada barang di gerai ini yang cocok dengan pencarian atau filter status yang dipilih."
                    action={
                      <Button variant="secondary" size="sm" onClick={resetFilters}>
                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        Reset filter
                      </Button>
                    }
                    className="rounded-panel border border-dashed border-line-strong py-10"
                  />
                ) : (
                  <div className="overflow-x-auto rounded-panel border border-line">
                    <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                      <caption className="sr-only">
                        Stok barang di {selectedStore.name}, {filteredStocks.length} baris
                      </caption>
                      <thead className="bg-inset/80 text-xs font-semibold uppercase tracking-[0.06em] text-ink-3">
                        <tr>
                          <th scope="col" className="px-4 py-3">Barang</th>
                          <th scope="col" className="px-4 py-3 text-right">Stok di gerai</th>
                          <th scope="col" className="px-4 py-3 text-right">Min / Maks</th>
                          <th scope="col" className="px-4 py-3">Status</th>
                          <th scope="col" className="px-4 py-3 text-right">Nilai stok</th>
                          <th scope="col" className="px-4 py-3 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line bg-white">
                        {filteredStocks.map((row) => (
                          <tr key={row.productId} className="transition-colors hover:bg-inset/60">
                            <td className="px-4 py-3">
                              <p className="font-bold text-ink">{row.name}</p>
                              <p className="mt-0.5 text-xs text-ink-2">
                                {row.sku} · {row.categoryName}
                              </p>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <p className="text-base font-extrabold tracking-[-0.01em] text-ink tabular">
                                {formatNumber(row.quantity)} <span className="text-xs font-semibold text-ink-3">{row.unit}</span>
                              </p>
                              <p className="mt-0.5 text-2xs text-ink-3 tabular">{formatCurrency(row.price)}/{row.unit}</p>
                            </td>
                            <td className="px-4 py-3 text-right text-xs text-ink-2 tabular">
                              <p>{formatNumber(row.minStock)} min</p>
                              <p className="mt-0.5">{formatNumber(row.maxStock)} maks</p>
                            </td>
                            <td className="px-4 py-3">
                              <StockStatusBadge status={row.status} className="hidden sm:inline-flex" />
                              <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-2 sm:hidden">
                                <span className={cn('h-2 w-2 rounded-full', STATUS_DOT[row.status])} aria-hidden="true" />
                                {row.status === 'AMAN'
                                  ? 'Aman'
                                  : row.status === 'HAMPIR_HABIS'
                                    ? 'Hampir habis'
                                    : row.status === 'HABIS'
                                      ? 'Habis'
                                      : row.status === 'MENUMPUK'
                                        ? 'Menumpuk'
                                        : 'Kedaluwarsa'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-semibold text-ink tabular" title={formatCurrency(row.stockValue)}>
                              {formatCurrency(row.stockValue, true)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <Link
                                href={`/barang?produk=${row.productId}`}
                                className="inline-flex items-center gap-1 rounded-control px-2 py-1 text-xs font-bold text-primary transition-colors hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                                aria-label={`Lihat detail ${row.name} di Data Barang`}
                              >
                                Detail
                                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Perbandingan Stok Antar Gerai"
              description={`${data.comparison.length} produk × ${data.stores.length} gerai · kolom gerai terpilih disorot${
                query ? ' · mengikuti pencarian di atas' : ''
              }`}
              action={
                <Badge tone="primary" withDot>
                  Kolom tersorot: {shortStoreName(selectedStore.name)}
                </Badge>
              }
            />
            <CardBody className="flex flex-col gap-3 pt-4">
              {filteredComparison.length === 0 ? (
                <EmptyState
                  icon={<Search className="h-6 w-6" />}
                  title="Produk tidak ditemukan"
                  description="Tidak ada produk pada tabel perbandingan yang cocok dengan pencarian."
                  className="rounded-panel border border-dashed border-line-strong py-10"
                />
              ) : (
                <div className="overflow-x-auto rounded-panel border border-line">
                  <table className="w-full min-w-[860px] border-collapse text-left text-sm">
                    <caption className="sr-only">
                      Perbandingan jumlah stok setiap produk di seluruh gerai. Kolom {selectedStore.name} sedang disorot.
                    </caption>
                    <thead className="bg-inset/80 text-xs font-semibold uppercase tracking-[0.06em] text-ink-3">
                      <tr>
                        <th scope="col" className="sticky left-0 z-10 bg-inset px-4 py-3">Produk</th>
                        {data.stores.map((store) => {
                          const active = store.id === selectedStore.id;
                          return (
                            <th
                              key={store.id}
                              scope="col"
                              className={cn(
                                'px-3 py-3 text-right align-bottom',
                                active ? 'bg-primary-50 text-primary-700' : ''
                              )}
                              title={`${store.name} · ${store.city}`}
                            >
                              <span className="block whitespace-nowrap">{shortStoreName(store.name)}</span>
                              <span
                                className={cn(
                                  'mt-0.5 block text-[10px] font-semibold normal-case tracking-normal',
                                  active ? 'text-primary-700/80' : 'text-ink-3'
                                )}
                              >
                                {store.code}
                                {store.isMain ? ' · Utama' : ''}
                              </span>
                            </th>
                          );
                        })}
                        <th scope="col" className="px-4 py-3 text-right align-bottom">
                          Total
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line bg-white">
                      {filteredComparison.map((row) => (
                        <tr key={row.productId} className="transition-colors hover:bg-inset/60">
                          <th scope="row" className="sticky left-0 z-10 bg-white px-4 py-3 text-left font-normal">
                            <Link
                              href={`/barang?produk=${row.productId}`}
                              className="group inline-flex max-w-[260px] flex-col rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                            >
                              <span className="truncate font-bold text-ink transition-colors group-hover:text-primary">{row.name}</span>
                              <span className="mt-0.5 truncate text-xs text-ink-2">
                                {row.sku} · {row.categoryName}
                              </span>
                            </Link>
                          </th>
                          {data.stores.map((store) => {
                            const value = row.quantities[store.id] ?? 0;
                            const active = store.id === selectedStore.id;
                            return (
                              <td
                                key={store.id}
                                className={cn(
                                  'whitespace-nowrap px-3 py-3 text-right tabular',
                                  active ? 'bg-primary-50/70 font-extrabold text-primary-700' : value === 0 ? 'text-ink-3' : 'text-ink'
                                )}
                              >
                                {formatNumber(value)}
                              </td>
                            );
                          })}
                          <td className="whitespace-nowrap px-4 py-3 text-right font-extrabold text-ink tabular">
                            {formatNumber(row.total)} <span className="text-2xs font-semibold text-ink-3">{row.unit}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t-2 border-line bg-inset/70 text-sm font-extrabold text-ink">
                      <tr>
                        <th scope="row" className="sticky left-0 z-10 bg-inset px-4 py-3 text-left text-xs font-bold uppercase tracking-[0.06em] text-ink-2">
                          Total unit
                        </th>
                        {data.stores.map((store) => (
                          <td
                            key={store.id}
                            className={cn(
                              'whitespace-nowrap px-3 py-3 text-right tabular',
                              store.id === selectedStore.id ? 'bg-primary-50 text-primary-700' : ''
                            )}
                          >
                            {formatNumber(store.totalUnits)}
                          </td>
                        ))}
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular">
                          {formatNumber(data.stores.reduce((sum, store) => sum + store.totalUnits, 0))}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-2">
                <span className="inline-flex items-center gap-1.5">
                  <Calculator className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                  Total unit seluruh gerai: <span className="font-bold text-ink tabular">{formatNumber(data.totalInventory)} unit</span>
                </span>
                <span className="text-ink-3" aria-hidden="true">
                  ·
                </span>
                <span>
                  Sama dengan total stok di <Link href="/barang" className="font-semibold text-primary hover:underline">Data Barang</Link>
                </span>
              </div>
            </CardBody>
          </Card>
        </>
      )}
    </div>
  );
}
