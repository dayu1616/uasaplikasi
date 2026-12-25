'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Eye,
  PackageSearch,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { apiFetch, getErrorMessage } from '@/lib/client';
import { can, type Role } from '@/lib/roles';
import {
  cn,
  daysUntilDate,
  expiryLabel,
  formatCurrency,
  formatDateOnly,
  formatNumber,
  STOCK_FILTER_OPTIONS,
} from '@/lib/utils';
import type { CategoryDTO, ProductDetailDTO, ProductDTO, ProductsPageData, SupplierDTO } from '@/types/stoqo';
import { PageHeader, EmptyState, InfoNote } from '@/components/ui/misc';
import { Card } from '@/components/ui/card';
import { Badge, StockStatusBadge } from '@/components/ui/badge';
import { Button, buttonStyles } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { useToast } from '@/components/ui/toast';
import { ProductFormDrawer } from './product-form-drawer';
import { ProductDetailDrawer } from './product-detail-drawer';
import { StockMovementDialog } from './stock-movement-dialog';

type StatusFilter = (typeof STOCK_FILTER_OPTIONS)[number]['value'];
type SortKey = 'name-asc' | 'name-desc' | 'stock-asc' | 'stock-desc' | 'expiry';

const PAGE_SIZE = 10;

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'name-asc', label: 'Nama A–Z' },
  { value: 'name-desc', label: 'Nama Z–A' },
  { value: 'stock-asc', label: 'Stok terendah' },
  { value: 'stock-desc', label: 'Stok tertinggi' },
  { value: 'expiry', label: 'Kedaluwarsa terdekat' },
];

function expiryTone(product: ProductDTO): string {
  if (product.expiryState === 'EXPIRED') return 'text-danger';
  if (product.expiryState === 'SOON') return 'text-warning';
  return 'text-ink-3';
}

export function ProductsView({
  initialData,
  role,
  initialProductId,
  initialAdd,
  initialStatus,
  initialCategoryId,
}: {
  initialData: ProductsPageData;
  role: Role;
  initialProductId: string | null;
  initialAdd: boolean;
  initialStatus: StatusFilter;
  initialCategoryId: string;
}) {
  const toast = useToast();
  const [products, setProducts] = useState<ProductDTO[]>(initialData.products);
  const [categories, setCategories] = useState<CategoryDTO[]>(initialData.categories);
  const [suppliers, setSuppliers] = useState<SupplierDTO[]>(initialData.suppliers);
  const [settings, setSettings] = useState(initialData.settings);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState(initialCategoryId);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(initialStatus);
  const [sort, setSort] = useState<SortKey>('name-asc');
  const [page, setPage] = useState(1);

  // Sinkronkan filter bila pengguna berpindah tautan dalam (mis. dari dasbor) saat halaman sudah terbuka.
  useEffect(() => {
    setCategoryFilter(initialCategoryId);
    setStatusFilter(initialStatus);
    setPage(1);
  }, [initialStatus, initialCategoryId]);

  const [formState, setFormState] = useState<{ mode: 'create' } | { mode: 'edit'; product: ProductDTO } | null>(() =>
    initialAdd && can(role, 'products.create') ? { mode: 'create' } : null
  );
  const [detailId, setDetailId] = useState<string | null>(initialProductId);
  const [detail, setDetail] = useState<ProductDetailDTO | null>(null);
  const [detailLoading, setDetailLoading] = useState(Boolean(initialProductId));
  const [detailError, setDetailError] = useState<string | null>(null);
  const [stockTarget, setStockTarget] = useState<ProductDTO | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProductDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canCreate = can(role, 'products.create');
  const canEdit = can(role, 'products.edit');
  const canDelete = can(role, 'products.delete');
  const canStock = can(role, 'stock.manage');
  const canForecast = can(role, 'forecast.view');

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await apiFetch<ProductsPageData>('/api/products');
      setProducts(data.products);
      setCategories(data.categories);
      setSuppliers(data.suppliers);
      setSettings(data.settings);
      setLoadError(null);
    } catch (error) {
      setLoadError(getErrorMessage(error));
    } finally {
      setRefreshing(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      const data = await apiFetch<ProductDetailDTO>(`/api/products/${id}`);
      setDetail(data);
    } catch (error) {
      setDetail(null);
      setDetailError(getErrorMessage(error));
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialProductId) void loadDetail(initialProductId);
  }, [initialProductId, loadDetail]);

  const openDetail = useCallback(
    (id: string) => {
      setDetailId(id);
      setDetail(null);
      setDetailError(null);
      void loadDetail(id);
    },
    [loadDetail]
  );

  function closeDetail() {
    setDetailId(null);
    setDetail(null);
    setDetailError(null);
    setDetailLoading(false);
  }

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = products.filter((product) => {
      if (query && !`${product.name} ${product.sku} ${product.categoryName} ${product.supplierName}`.toLowerCase().includes(query)) {
        return false;
      }
      if (categoryFilter !== 'ALL' && product.categoryId !== categoryFilter) return false;
      if (statusFilter === 'MENIPIS') {
        if (product.quantity > product.minStock) return false;
      } else if (statusFilter === 'KEDALUWARSA_SEMUA') {
        // Sama dengan kartu dasbor: kedaluwarsa (masih ada stok) atau mendekati kedaluwarsa.
        if (product.status !== 'KEDALUWARSA' && product.expiryState !== 'SOON') return false;
      } else if (statusFilter === 'MENDEKATI_KEDALUWARSA') {
        if (product.expiryState !== 'SOON') return false;
      } else if (statusFilter !== 'ALL' && product.status !== statusFilter) {
        return false;
      }
      return true;
    });

    list.sort((a, b) => {
      switch (sort) {
        case 'name-desc':
          return b.name.localeCompare(a.name, 'id');
        case 'stock-asc':
          return a.quantity - b.quantity || a.name.localeCompare(b.name, 'id');
        case 'stock-desc':
          return b.quantity - a.quantity || a.name.localeCompare(b.name, 'id');
        case 'expiry': {
          const da = a.expiryDate ? daysUntilDate(a.expiryDate) ?? Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER;
          const db = b.expiryDate ? daysUntilDate(b.expiryDate) ?? Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER;
          return da - db || a.name.localeCompare(b.name, 'id');
        }
        default:
          return a.name.localeCompare(b.name, 'id');
      }
    });
    return list;
  }, [products, search, categoryFilter, statusFilter, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const hasFilter = search.trim() !== '' || categoryFilter !== 'ALL' || statusFilter !== 'ALL';

  function resetFilters() {
    setSearch('');
    setCategoryFilter('ALL');
    setStatusFilter('ALL');
    setPage(1);
  }

  function handleSaved(product: ProductDetailDTO, message: string) {
    toast.success(message);
    setFormState(null);
    setDetailId(product.id);
    setDetail(product);
    setDetailError(null);
    setDetailLoading(false);
    void refresh();
  }

  function handleStockSuccess(message: string, product: ProductDetailDTO) {
    toast.success(message);
    setStockTarget(null);
    if (detailId === product.id) {
      setDetail(product);
      setDetailError(null);
      setDetailLoading(false);
    }
    void refresh();
  }

  async function handleDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const result = await apiFetch<{ message: string }>(`/api/products/${deleteTarget.id}`, { method: 'DELETE' });
      toast.success(result.message);
      if (detailId === deleteTarget.id) closeDetail();
      setDeleteTarget(null);
      await refresh();
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setDeleting(false);
    }
  }

  function renderRowActions(product: ProductDTO, compact = false) {
    if (compact) {
      return (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => openDetail(product.id)}>
            <Eye className="h-4 w-4" aria-hidden="true" />
            Detail
          </Button>
          {canStock ? (
            <Button variant="soft" size="sm" onClick={() => setStockTarget(product)}>
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              Stok
            </Button>
          ) : null}
          {canEdit ? (
            <Button variant="secondary" size="sm" onClick={() => setFormState({ mode: 'edit', product })}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
              Edit
            </Button>
          ) : null}
          {canDelete ? (
            <Button variant="danger-soft" size="sm" onClick={() => setDeleteTarget(product)}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Hapus
            </Button>
          ) : null}
        </div>
      );
    }
    return (
      <div className="flex items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={() => openDetail(product.id)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-control text-ink-2 transition-colors hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          aria-label={`Lihat detail ${product.name}`}
          title="Lihat detail"
        >
          <Eye className="h-4 w-4" aria-hidden="true" />
        </button>
        {canStock ? (
          <button
            type="button"
            onClick={() => setStockTarget(product)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-control text-ink-2 transition-colors hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            aria-label={`Catat pergerakan stok ${product.name}`}
            title="Catat pergerakan stok"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
        {canEdit ? (
          <button
            type="button"
            onClick={() => setFormState({ mode: 'edit', product })}
            className="inline-flex h-8 w-8 items-center justify-center rounded-control text-ink-2 transition-colors hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            aria-label={`Edit ${product.name}`}
            title="Edit barang"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
        {canDelete ? (
          <button
            type="button"
            onClick={() => setDeleteTarget(product)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-control text-ink-2 transition-colors hover:bg-danger-soft hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/30"
            aria-label={`Hapus ${product.name}`}
            title="Hapus barang"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    );
  }

  function expiryLine(product: ProductDTO) {
    if (product.expiryState === 'EXPIRED') {
      return <span className="block text-xs font-semibold text-danger">{expiryLabel(product.daysToExpiry)}</span>;
    }
    if (product.expiryState === 'SOON') {
      return <span className="block text-xs font-semibold text-warning">Kedaluwarsa {expiryLabel(product.daysToExpiry)}</span>;
    }
    return null;
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Persediaan"
        title="Data Barang"
        description="Pantau stok, status, dan tanggal kedaluwarsa barang. Catat barang masuk, keluar, penjualan, dan penyesuaian stok dari satu tempat."
        actions={
          <>
            {canForecast ? (
              <Link href="/prediksi" className={buttonStyles({ variant: 'secondary' })}>
                <TrendingUp className="h-4 w-4" aria-hidden="true" />
                Prediksi Stok
              </Link>
            ) : null}
            {canCreate ? (
              <Button onClick={() => setFormState({ mode: 'create' })}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Tambah Barang
              </Button>
            ) : null}
          </>
        }
      />

      {loadError ? (
        <InfoNote
          tone="warning"
          icon={<AlertTriangle className="h-4 w-4" />}
        >
          Daftar barang mungkin belum terbaru: {loadError}{' '}
          <button type="button" onClick={() => void refresh()} className="font-bold underline underline-offset-2">
            Muat ulang
          </button>
        </InfoNote>
      ) : null}

      <Card className="p-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
          <div className="relative min-w-0 xl:flex-1">
            <label htmlFor="product-search" className="sr-only">
              Cari barang
            </label>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
            <input
              id="product-search"
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Cari nama barang, SKU, kategori, atau supplier…"
              className="field-input pl-10"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:flex xl:items-center">
            <div>
              <label htmlFor="filter-category" className="sr-only">
                Filter kategori
              </label>
              <select
                id="filter-category"
                className="field-input w-full xl:w-[176px]"
                value={categoryFilter}
                onChange={(event) => {
                  setCategoryFilter(event.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">Semua kategori</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="filter-status" className="sr-only">
                Filter status stok
              </label>
              <select
                id="filter-status"
                className="field-input w-full xl:w-[236px]"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value as StatusFilter);
                  setPage(1);
                }}
              >
                {STOCK_FILTER_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sort-products" className="sr-only">
                Urutkan barang
              </label>
              <select
                id="sort-products"
                className="field-input w-full xl:w-[190px]"
                value={sort}
                onChange={(event) => {
                  setSort(event.target.value as SortKey);
                  setPage(1);
                }}
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    Urutkan: {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          <p className="text-sm text-ink-2">
            <span className="font-bold text-ink tabular">{filtered.length}</span> dari{' '}
            <span className="font-semibold text-ink tabular">{products.length}</span> barang
            {hasFilter ? ' sesuai filter' : ''}
            {refreshing ? <span className="ml-2 text-xs text-ink-3">Memperbarui…</span> : null}
          </p>
          {hasFilter ? (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-control px-2 py-1 text-sm font-semibold text-primary transition-colors hover:bg-primary-50"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset filter
            </button>
          ) : null}
        </div>
      </Card>

      {products.length === 0 ? (
        <Card>
          <EmptyState
            icon={<PackageSearch className="h-6 w-6" />}
            title="Belum ada barang terdaftar"
            description={
              canCreate
                ? 'Mulai dengan menambahkan barang pertama Anda. Stok awal dan riwayatnya akan tercatat otomatis.'
                : 'Barang yang ditambahkan Admin Gudang atau Admin Sistem akan muncul di sini.'
            }
            action={
              canCreate ? (
                <Button onClick={() => setFormState({ mode: 'create' })}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Tambah Barang
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<PackageSearch className="h-6 w-6" />}
            title="Barang tidak ditemukan"
            description="Tidak ada barang yang cocok dengan pencarian atau filter yang dipilih. Coba kata kunci lain atau reset filter."
            action={
              <Button variant="secondary" onClick={resetFilters}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Reset filter
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          {/* Tabel untuk layar sedang & besar */}
          <Card className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-line bg-inset/70 text-xs font-bold uppercase tracking-[0.06em] text-ink-2">
                    <th scope="col" className="px-4 py-3">Barang</th>
                    <th scope="col" className="px-4 py-3">Stok</th>
                    <th scope="col" className="px-4 py-3">Status</th>
                    <th scope="col" className="px-4 py-3">Harga Jual</th>
                    <th scope="col" className="px-4 py-3">Supplier</th>
                    <th scope="col" className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((product) => (
                    <tr key={product.id} className="table-row-hover border-b border-line last:border-0">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => openDetail(product.id)}
                          className="group max-w-[280px] text-left focus-visible:outline-none"
                        >
                          <span className="block truncate text-base font-bold text-ink transition-colors group-hover:text-primary group-focus-visible:text-primary group-focus-visible:underline">
                            {product.name}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-ink-2">
                            {product.sku} · {product.categoryName}
                          </span>
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-base font-bold text-ink tabular">
                          {formatNumber(product.quantity)} <span className="text-xs font-semibold text-ink-3">{product.unit}</span>
                        </p>
                        <p className="mt-0.5 text-xs text-ink-3 tabular">
                          Min {formatNumber(product.minStock)} · Maks {formatNumber(product.maxStock)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <StockStatusBadge status={product.status} />
                        {expiryLine(product)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-sm font-bold text-ink tabular">{formatCurrency(product.price)}</p>
                        <p className="mt-0.5 text-xs text-ink-3 tabular">Nilai {formatCurrency(product.stockValue, true)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="max-w-[190px] truncate text-sm font-semibold text-ink">{product.supplierName}</p>
                        <p className="mt-0.5 text-xs text-ink-3">Kirim {product.supplierLeadTime} hari</p>
                      </td>
                      <td className="px-4 py-3">{renderRowActions(product)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-line px-4 py-4">
              <Pagination page={safePage} pageCount={pageCount} total={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
            </div>
          </Card>

          {/* Kartu untuk ponsel */}
          <div className="flex flex-col gap-3 md:hidden">
            {pageItems.map((product) => (
              <article key={product.id} className="rounded-card border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(20,23,58,0.04)]">
                <div className="flex items-start justify-between gap-3">
                  <button type="button" onClick={() => openDetail(product.id)} className="min-w-0 text-left">
                    <h3 className="text-md font-bold leading-snug text-ink">{product.name}</h3>
                    <p className="mt-0.5 text-xs text-ink-2">
                      {product.sku} · {product.categoryName}
                    </p>
                  </button>
                  <StockStatusBadge status={product.status} className="shrink-0" />
                </div>

                {product.expiryState === 'SOON' || product.expiryState === 'EXPIRED' ? (
                  <p className={cn('mt-2 text-xs font-semibold', expiryTone(product))}>
                    {product.expiryState === 'EXPIRED'
                      ? `Kedaluwarsa ${formatDateOnly(product.expiryDate)} (${expiryLabel(product.daysToExpiry)})`
                      : `Kedaluwarsa ${formatDateOnly(product.expiryDate)} · ${expiryLabel(product.daysToExpiry)}`}
                  </p>
                ) : null}

                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-line pt-3 text-sm">
                  <div>
                    <dt className="text-xs text-ink-3">Stok</dt>
                    <dd className="font-bold text-ink tabular">
                      {formatNumber(product.quantity)} <span className="text-xs font-semibold text-ink-3">{product.unit}</span>
                    </dd>
                    <dd className="text-2xs text-ink-3 tabular">
                      Min {formatNumber(product.minStock)} · Maks {formatNumber(product.maxStock)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-3">Harga jual</dt>
                    <dd className="font-bold text-ink tabular">{formatCurrency(product.price)}</dd>
                    <dd className="text-2xs text-ink-3 tabular">Nilai {formatCurrency(product.stockValue, true)}</dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-xs text-ink-3">Supplier</dt>
                    <dd className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-ink">
                      {product.supplierName}
                      <Badge tone="neutral">Kirim {product.supplierLeadTime} hari</Badge>
                    </dd>
                  </div>
                </dl>

                <div className="mt-3.5 border-t border-line pt-3">{renderRowActions(product, true)}</div>
              </article>
            ))}
            <div className="rounded-card border border-line bg-surface px-4 py-4">
              <Pagination page={safePage} pageCount={pageCount} total={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
            </div>
          </div>
        </>
      )}

      {!canEdit || !canStock ? (
        <p className="text-xs leading-relaxed text-ink-3">
          Peran Anda dapat melihat data barang{canForecast ? ' dan membuka halaman prediksi stok' : ''}. Penambahan, pengubahan, dan pencatatan
          pergerakan stok dilakukan oleh Admin Gudang atau Admin Sistem.
        </p>
      ) : null}

      <ProductFormDrawer
        open={formState !== null}
        onClose={() => setFormState(null)}
        product={formState?.mode === 'edit' ? formState.product : null}
        categories={categories}
        suppliers={suppliers}
        expiryWarningDays={settings.expiryWarningDays}
        onSaved={handleSaved}
      />

      <ProductDetailDrawer
        open={detailId !== null}
        onClose={closeDetail}
        product={detail && detailId === detail.id ? detail : null}
        loading={detailLoading}
        error={detailError}
        role={role}
        expiryWarningDays={settings.expiryWarningDays}
        onRetry={() => {
          if (detailId) void loadDetail(detailId);
        }}
        onEdit={(product) => setFormState({ mode: 'edit', product })}
        onStock={(product) => setStockTarget(product)}
        onDelete={(product) => setDeleteTarget(product)}
      />

      <StockMovementDialog
        open={stockTarget !== null}
        onClose={() => setStockTarget(null)}
        product={stockTarget}
        onSuccess={handleStockSuccess}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(next) => {
          if (!next && !deleting) setDeleteTarget(null);
        }}
        title="Hapus barang?"
        description={
          <>
            <span className="font-semibold text-ink">{deleteTarget?.name}</span> ({deleteTarget?.sku}) akan dihapus permanen beserta riwayat
            penjualan, transaksi stok, dan pesanan terkait. Tindakan ini tidak dapat dibatalkan.
          </>
        }
        confirmLabel="Ya, hapus barang"
        tone="danger"
        loading={deleting}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
