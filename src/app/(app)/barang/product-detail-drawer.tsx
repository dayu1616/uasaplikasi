'use client';

import Link from 'next/link';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  CalendarDays,
  Clock,
  MapPin,
  PackageCheck,
  Pencil,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  Trash2,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { can, type Role } from '@/lib/roles';
import { TRANSACTION_TYPE_LABEL, TRANSACTION_TYPE_TONE } from '@/lib/orders';
import {
  cn,
  expiryLabel,
  formatCurrency,
  formatDateOnly,
  formatDateTime,
  formatNumber,
  formatSignedNumber,
  STOCK_STATUS_META,
} from '@/lib/utils';
import type { ProductDetailDTO, ProductTransactionDTO } from '@/types/stoqo';
import { Drawer } from '@/components/ui/modal';
import { Button, buttonStyles } from '@/components/ui/button';
import { Badge, StockStatusBadge } from '@/components/ui/badge';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/misc';

const TXN_ICON: Record<ProductTransactionDTO['type'], typeof Boxes> = {
  IN: ArrowDownToLine,
  RECEIPT: PackageCheck,
  OUT: ArrowUpFromLine,
  SALE: ShoppingBag,
  ADJUSTMENT: SlidersHorizontal,
};

export function ProductDetailDrawer({
  open,
  onClose,
  product,
  loading,
  error,
  role,
  onRetry,
  onEdit,
  onStock,
  onDelete,
  expiryWarningDays,
}: {
  open: boolean;
  onClose: () => void;
  product: ProductDetailDTO | null;
  loading: boolean;
  error: string | null;
  role: Role;
  onRetry: () => void;
  onEdit: (product: ProductDetailDTO) => void;
  onStock: (product: ProductDetailDTO) => void;
  onDelete: (product: ProductDetailDTO) => void;
  expiryWarningDays: number;
}) {
  const canEdit = can(role, 'products.edit');
  const canDelete = can(role, 'products.delete');
  const canStock = can(role, 'stock.manage');
  const canForecast = can(role, 'forecast.view');

  const title = product?.name ?? (loading ? 'Memuat detail barang…' : 'Detail Barang');

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={title}
      description={product ? `${product.sku} · ${product.categoryName}` : 'Informasi lengkap barang dan riwayat pergerakan stok.'}
      widthClassName="sm:max-w-[600px]"
      footer={
        product ? (
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div>
              {canDelete ? (
                <Button variant="danger-soft" size="sm" onClick={() => onDelete(product)}>
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Hapus
                </Button>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              {canEdit ? (
                <Button variant="secondary" size="sm" onClick={() => onEdit(product)}>
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  Edit
                </Button>
              ) : null}
              {canStock ? (
                <Button size="sm" onClick={() => onStock(product)}>
                  <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                  Catat Pergerakan Stok
                </Button>
              ) : null}
            </div>
          </div>
        ) : (
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
        )
      }
    >
      {loading ? (
        <div className="flex flex-col gap-4" aria-label="Memuat detail barang">
          <Skeleton className="h-28 w-full rounded-panel" />
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-16 w-full rounded-panel" />
            <Skeleton className="h-16 w-full rounded-panel" />
            <Skeleton className="h-16 w-full rounded-panel" />
            <Skeleton className="h-16 w-full rounded-panel" />
          </div>
          <Skeleton className="h-40 w-full rounded-panel" />
        </div>
      ) : error ? (
        <ErrorState title="Gagal memuat detail barang" description={error} onRetry={onRetry} />
      ) : product ? (
        <div className="flex flex-col gap-5">
          {/* Ringkasan stok */}
          <section className="rounded-panel border border-line bg-gradient-to-br from-primary-50/70 via-white to-accent-50/60 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-3">Stok saat ini</p>
                <p className="mt-1 flex items-baseline gap-2">
                  <span className="text-4xl font-extrabold tracking-[-0.03em] text-ink tabular">{formatNumber(product.quantity)}</span>
                  <span className="text-md font-semibold text-ink-2">{product.unit}</span>
                </p>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <StockStatusBadge status={product.status} />
                {product.expiryState === 'EXPIRED' ? (
                  <Badge tone="danger">{expiryLabel(product.daysToExpiry)}</Badge>
                ) : product.expiryState === 'SOON' ? (
                  <Badge tone="warning">{expiryLabel(product.daysToExpiry)}</Badge>
                ) : null}
              </div>
            </div>

            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between text-xs text-ink-2">
                <span>Min {formatNumber(product.minStock)}</span>
                <span>Maks {formatNumber(product.maxStock)}</span>
              </div>
              <div className="relative h-2.5 overflow-hidden rounded-full bg-white">
                <div
                  className={cn('h-full rounded-full transition-all', STOCK_STATUS_META[product.status].dot)}
                  style={{ width: `${Math.min(100, Math.max(3, (product.quantity / Math.max(1, product.maxStock)) * 100))}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-2">{STOCK_STATUS_META[product.status].description}</p>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line/80 pt-3">
              <div>
                <p className="text-xs text-ink-3">Nilai stok (harga jual)</p>
                <p className="mt-0.5 text-base font-bold text-ink tabular">{formatCurrency(product.stockValue)}</p>
              </div>
              <div>
                <p className="text-xs text-ink-3">Harga jual per {product.unit}</p>
                <p className="mt-0.5 text-base font-bold text-ink tabular">{formatCurrency(product.price)}</p>
              </div>
            </div>
          </section>

          {/* Statistik penjualan */}
          <section aria-label="Ringkasan penjualan" className="grid grid-cols-3 gap-3">
            <div className="rounded-panel border border-line bg-white px-3.5 py-3">
              <p className="text-xs font-semibold text-ink-2">Terjual 7 hari</p>
              <p className="mt-1 text-lg font-extrabold text-ink tabular">{formatNumber(product.salesLast7)}</p>
              <p className="text-2xs text-ink-3">{product.unit}</p>
            </div>
            <div className="rounded-panel border border-line bg-white px-3.5 py-3">
              <p className="text-xs font-semibold text-ink-2">Terjual 30 hari</p>
              <p className="mt-1 text-lg font-extrabold text-ink tabular">{formatNumber(product.salesLast30)}</p>
              <p className="text-2xs text-ink-3">{product.unit}</p>
            </div>
            <div className="rounded-panel border border-line bg-white px-3.5 py-3">
              <p className="text-xs font-semibold text-ink-2">Rata-rata/hari</p>
              <p className="mt-1 text-lg font-extrabold text-ink tabular">{product.avgDailySales.toLocaleString('id-ID')}</p>
              <p className="text-2xs text-ink-3">{product.unit} · 30 hari</p>
            </div>
          </section>

          {canForecast ? (
            <Link href={`/prediksi?produk=${product.id}`} className={buttonStyles({ variant: 'soft', size: 'sm', className: 'w-full' })}>
              <TrendingUp className="h-4 w-4" aria-hidden="true" />
              Lihat prediksi statistik & rekomendasi pesanan
            </Link>
          ) : null}

          {/* Informasi barang */}
          <section aria-label="Informasi barang" className="rounded-panel border border-line bg-white">
            <h3 className="border-b border-line px-4 py-3 text-sm font-bold text-ink">Informasi Barang</h3>
            <dl className="grid grid-cols-1 gap-3.5 p-4 text-sm sm:grid-cols-2">
              <div className="flex items-start gap-2.5">
                <Boxes className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
                <div>
                  <dt className="text-xs text-ink-3">Kategori</dt>
                  <dd className="font-semibold text-ink">{product.categoryName}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Truck className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
                <div>
                  <dt className="text-xs text-ink-3">Supplier</dt>
                  <dd className="font-semibold text-ink">{product.supplierName}</dd>
                  <dd className="text-xs text-ink-2">Waktu kirim {product.supplierLeadTime} hari</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
                <div>
                  <dt className="text-xs text-ink-3">Lokasi penyimpanan</dt>
                  <dd className="font-semibold text-ink">{product.location}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
                <div>
                  <dt className="text-xs text-ink-3">Tanggal kedaluwarsa</dt>
                  <dd className="font-semibold text-ink">{formatDateOnly(product.expiryDate, { day: 'numeric', month: 'long', year: 'numeric' })}</dd>
                  <dd
                    className={cn(
                      'text-xs',
                      product.expiryState === 'EXPIRED'
                        ? 'font-semibold text-danger'
                        : product.expiryState === 'SOON'
                          ? 'font-semibold text-warning'
                          : 'text-ink-2'
                    )}
                  >
                    {product.daysToExpiry === null
                      ? 'Tanpa tanggal kedaluwarsa'
                      : product.expiryState === 'EXPIRED' || product.expiryState === 'SOON'
                        ? expiryLabel(product.daysToExpiry)
                        : `${expiryLabel(product.daysToExpiry)} · peringatan ${expiryWarningDays} hari`}
                  </dd>
                </div>
              </div>
              {product.description ? (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-ink-3">Deskripsi</dt>
                  <dd className="mt-0.5 leading-relaxed text-ink-2">{product.description}</dd>
                </div>
              ) : null}
            </dl>
          </section>

          {/* Riwayat transaksi */}
          <section aria-label="Riwayat transaksi terbaru" className="rounded-panel border border-line bg-white">
            <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
              <h3 className="text-sm font-bold text-ink">Riwayat Pergerakan Terbaru</h3>
              <span className="text-xs text-ink-3">{product.recentTransactions.length} transaksi terakhir</span>
            </div>
            {product.recentTransactions.length === 0 ? (
              <EmptyState
                icon={<Clock className="h-6 w-6" />}
                title="Belum ada pergerakan stok"
                description="Transaksi stok masuk, keluar, penjualan, dan penyesuaian akan muncul di sini."
                className="py-8"
              />
            ) : (
              <ul className="divide-y divide-line">
                {product.recentTransactions.map((txn) => {
                  const Icon = TXN_ICON[txn.type];
                  return (
                    <li key={txn.id} className="flex items-start gap-3 px-4 py-3">
                      <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border', TRANSACTION_TYPE_TONE[txn.type])}>
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <p className="text-sm font-bold text-ink">{TRANSACTION_TYPE_LABEL[txn.type]}</p>
                          <span
                            className={cn(
                              'text-sm font-bold tabular',
                              txn.quantity > 0 ? 'text-success' : 'text-ink'
                            )}
                          >
                            {formatSignedNumber(txn.quantity)} {product.unit}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-ink-2 tabular">
                          Stok {formatNumber(txn.stockBefore)} → {formatNumber(txn.stockAfter)}
                        </p>
                        {txn.note ? <p className="mt-1 text-xs leading-relaxed text-ink-2">{txn.note}</p> : null}
                        <p className="mt-1 text-2xs text-ink-3">
                          {formatDateTime(txn.createdAt)}
                          {txn.userName ? ` · ${txn.userName}` : ''}
                          {txn.reference ? ` · Ref: ${txn.reference}` : ''}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <p className="flex items-center gap-1.5 text-xs text-ink-3">
            <Store className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Terakhir diperbarui {formatDateTime(product.updatedAt)}
          </p>
        </div>
      ) : (
        <EmptyState title="Barang tidak ditemukan" description="Data barang mungkin sudah dihapus. Tutup panel lalu muat ulang daftar." />
      )}
    </Drawer>
  );
}
