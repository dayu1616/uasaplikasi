import type { PurchaseOrderStatus } from '@/types/stoqo';
import type { ProductTransactionDTO } from '@/types/stoqo';

export const ORDER_STATUS_META: Record<
  PurchaseOrderStatus,
  { label: string; pill: string; dot: string; description: string }
> = {
  SUBMITTED: {
    label: 'Menunggu Persetujuan',
    pill: 'border-warning-line bg-warning-soft text-warning-700',
    dot: 'bg-warning-bright',
    description: 'Pesanan sudah dibuat tim pengadaan dan menunggu persetujuan Manajer Toko.',
  },
  APPROVED: {
    label: 'Disetujui',
    pill: 'border-accent-100 bg-accent-50 text-accent-600',
    dot: 'bg-accent',
    description: 'Pesanan disetujui dan menunggu barang dikirim lalu diterima.',
  },
  RECEIVED: {
    label: 'Diterima',
    pill: 'border-success-line bg-success-soft text-success-700',
    dot: 'bg-success',
    description: 'Barang sudah diterima dan jumlah stok telah diperbarui.',
  },
  CANCELLED: {
    label: 'Dibatalkan',
    pill: 'border-line-strong bg-inset text-ink-2',
    dot: 'bg-ink-3',
    description: 'Pesanan dibatalkan dan tidak menambah stok.',
  },
};

export function orderStatusLabel(status: PurchaseOrderStatus): string {
  return ORDER_STATUS_META[status]?.label ?? status;
}

export const TRANSACTION_TYPE_LABEL: Record<ProductTransactionDTO['type'], string> = {
  IN: 'Barang Masuk',
  OUT: 'Barang Keluar',
  SALE: 'Penjualan',
  ADJUSTMENT: 'Penyesuaian Stok',
  RECEIPT: 'Pesanan Diterima',
};

export const TRANSACTION_TYPE_TONE: Record<ProductTransactionDTO['type'], string> = {
  IN: 'border-success-line bg-success-soft text-success-700',
  OUT: 'border-warning-line bg-warning-soft text-warning-700',
  SALE: 'border-accent-100 bg-accent-50 text-accent-600',
  ADJUSTMENT: 'border-line-strong bg-inset text-ink-2',
  RECEIPT: 'border-success-line bg-success-soft text-success-700',
};

export const STOCK_MODE_LABEL: Record<'IN' | 'OUT' | 'SALE' | 'ADJUST', string> = {
  IN: 'Barang Masuk',
  OUT: 'Barang Keluar',
  SALE: 'Catat Penjualan',
  ADJUST: 'Sesuaikan Stok',
};
