import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const TIME_ZONE = 'Asia/Jakarta';
const DAY_MS = 86_400_000;

/* -------------------------------------------------------------------------- */
/*  Angka & mata uang                                                         */
/* -------------------------------------------------------------------------- */

const numberFormatter = new Intl.NumberFormat('id-ID');
const compactFormatter = new Intl.NumberFormat('id-ID', {
  notation: 'compact',
  maximumFractionDigits: 1,
});
const currencyFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '0';
  return numberFormatter.format(Math.round(value));
}

export function formatCompact(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '0';
  return compactFormatter.format(value).replace(/\s/g, ' ');
}

export function formatDecimal(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '0';
  return value.toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatPercent(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '0%';
  return `${formatDecimal(value, digits)}%`;
}

export function formatSignedPercent(value: number, digits = 1): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${formatDecimal(value, digits)}%`;
}

export function formatSignedNumber(value: number): string {
  return `${value > 0 ? '+' : ''}${formatNumber(value)}`;
}

export function formatCurrency(value: number | null | undefined, compact = false): string {
  if (value === null || value === undefined || Number.isNaN(value)) return 'Rp 0';
  if (compact) {
    if (value >= 1_000_000_000) return `Rp ${formatDecimal(value / 1_000_000_000, 1)} M`;
    if (value >= 1_000_000) return `Rp ${formatDecimal(value / 1_000_000, 1)} jt`;
    if (value >= 1_000) return `Rp ${formatDecimal(value / 1_000, 0)} rb`;
  }
  return currencyFormatter.format(value).replace(/\u00a0/g, ' ');
}

/* -------------------------------------------------------------------------- */
/*  Tanggal — data harian disimpan sebagai UTC midnight                       */
/* -------------------------------------------------------------------------- */

export function startOfUtcDay(date: Date | string): Date {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export function addDays(date: Date | string, days: number): Date {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Date(d.getTime() + days * DAY_MS);
}

export function dayKey(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toISOString().slice(0, 10);
}

export function todayUtc(): Date {
  return startOfUtcDay(new Date());
}

export function todayKey(): string {
  return dayKey(todayUtc());
}

export function parseDayKey(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export function isValidDayKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00.000Z`).getTime());
}

export function formatDateOnly(
  date: Date | string | null | undefined,
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }
): string {
  if (!date) return '—';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', { ...options, timeZone: 'UTC' }).format(d);
}

export function formatDateLong(date: Date | string | null | undefined): string {
  return formatDateOnly(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export function formatDateShort(date: Date | string | null | undefined): string {
  return formatDateOnly(date, { day: 'numeric', month: 'short' });
}

export function formatDate(
  date: Date | string | null | undefined,
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }
): string {
  if (!date) return '—';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', { ...options, timeZone: TIME_ZONE }).format(d);
}

export function formatDateTime(date: Date | string | null | undefined): string {
  return formatDate(date, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatTime(date: Date | string | null | undefined): string {
  return formatDate(date, { hour: '2-digit', minute: '2-digit' });
}

export function formatDateInput(date: Date | string | null | undefined): string {
  if (!date) return '';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

export function formatDayLabel(day: string | Date, style: 'short' | 'weekday' | 'long' = 'short'): string {
  const d = typeof day === 'string' ? parseDayKey(day) : day;
  if (style === 'weekday') {
    return new Intl.DateTimeFormat('id-ID', { weekday: 'short', timeZone: 'UTC' }).format(d);
  }
  if (style === 'long') {
    return new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(d);
  }
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(d);
}

export function formatRelativeTime(date: Date | string | null | undefined): string {
  if (!date) return '—';
  const d = typeof date === 'string' ? new Date(date) : date;
  const diff = Date.now() - d.getTime();
  const future = diff < 0;
  const abs = Math.abs(diff);
  const minute = 60_000;
  const hour = 3_600_000;
  const day = 86_400_000;

  if (abs < minute) return future ? 'sebentar lagi' : 'baru saja';
  if (abs < hour) {
    const n = Math.round(abs / minute);
    return future ? `dalam ${n} menit` : `${n} menit lalu`;
  }
  if (abs < day) {
    const n = Math.round(abs / hour);
    return future ? `dalam ${n} jam` : `${n} jam lalu`;
  }
  if (abs < day * 30) {
    const n = Math.round(abs / day);
    return future ? `dalam ${n} hari` : `${n} hari lalu`;
  }
  return formatDateOnly(d);
}

export function formatDateRangeLabel(start: Date, end: Date): string {
  const sameYear = start.getUTCFullYear() === end.getUTCFullYear();
  const sameMonth = sameYear && start.getUTCMonth() === end.getUTCMonth();
  const dayFmt = new Intl.DateTimeFormat('id-ID', { day: 'numeric', timeZone: 'UTC' });
  const monthFmt = new Intl.DateTimeFormat('id-ID', { month: 'short', timeZone: 'UTC' });
  const yearFmt = new Intl.DateTimeFormat('id-ID', { year: 'numeric', timeZone: 'UTC' });

  if (sameMonth) {
    return `${dayFmt.format(start)}–${dayFmt.format(end)} ${monthFmt.format(end)} ${yearFmt.format(end)}`;
  }
  if (sameYear) {
    return `${dayFmt.format(start)} ${monthFmt.format(start)} – ${dayFmt.format(end)} ${monthFmt.format(end)} ${yearFmt.format(end)}`;
  }
  return `${formatDateOnly(start)} – ${formatDateOnly(end)}`;
}

export function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function truncate(text: string, max = 48): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/* -------------------------------------------------------------------------- */
/*  Status persediaan                                                         */
/* -------------------------------------------------------------------------- */

export type StockStatusKey = 'AMAN' | 'HAMPIR_HABIS' | 'HABIS' | 'MENUMPUK' | 'KEDALUWARSA';
export type ExpiryState = 'NONE' | 'SAFE' | 'SOON' | 'EXPIRED';

export interface StockState {
  status: StockStatusKey;
  expiryState: ExpiryState;
  daysToExpiry: number | null;
  isLow: boolean;
  isOverstock: boolean;
}

export function daysUntilDate(date: Date | string | null | undefined, today: Date = todayUtc()): number | null {
  if (!date) return null;
  const target = startOfUtcDay(typeof date === 'string' ? date : date);
  if (Number.isNaN(target.getTime())) return null;
  return Math.round((target.getTime() - startOfUtcDay(today).getTime()) / DAY_MS);
}

export function getStockState(input: {
  quantity: number;
  minStock: number;
  maxStock: number;
  expiryDate?: Date | string | null;
  warningDays?: number;
  today?: Date;
}): StockState {
  const { quantity, minStock, maxStock, expiryDate, warningDays = 30, today = todayUtc() } = input;
  const daysToExpiry = daysUntilDate(expiryDate, today);

  let expiryState: ExpiryState = 'NONE';
  if (daysToExpiry !== null) {
    if (daysToExpiry < 0) expiryState = 'EXPIRED';
    else if (daysToExpiry <= warningDays) expiryState = 'SOON';
    else expiryState = 'SAFE';
  }

  const isLow = quantity <= minStock;
  const isOverstock = maxStock > 0 && quantity >= maxStock;

  let status: StockStatusKey = 'AMAN';
  if (quantity <= 0) status = 'HABIS';
  else if (expiryState === 'EXPIRED') status = 'KEDALUWARSA';
  else if (isLow) status = 'HAMPIR_HABIS';
  else if (isOverstock) status = 'MENUMPUK';

  return { status, expiryState, daysToExpiry, isLow, isOverstock };
}

export interface StatusMeta {
  label: string;
  pill: string;
  dot: string;
  description: string;
}

export const STOCK_STATUS_META: Record<StockStatusKey, StatusMeta> = {
  AMAN: {
    label: 'Aman',
    pill: 'border-success-line bg-success-soft text-success-700',
    dot: 'bg-success',
    description: 'Jumlah stok berada di atas batas minimum dan belum mendekati kedaluwarsa.',
  },
  HAMPIR_HABIS: {
    label: 'Hampir Habis',
    pill: 'border-warning-line bg-warning-soft text-warning-700',
    dot: 'bg-warning-bright',
    description: 'Jumlah stok sudah mencapai atau berada di bawah batas minimum.',
  },
  HABIS: {
    label: 'Habis',
    pill: 'border-danger-line bg-danger-soft text-danger-700',
    dot: 'bg-danger',
    description: 'Stok barang kosong dan perlu segera diisi ulang.',
  },
  MENUMPUK: {
    label: 'Menumpuk',
    pill: 'border-primary-100 bg-primary-50 text-primary-700',
    dot: 'bg-primary',
    description: 'Jumlah stok sudah mencapai atau melewati batas maksimum gudang.',
  },
  KEDALUWARSA: {
    label: 'Kedaluwarsa',
    pill: 'border-danger-line bg-danger-soft text-danger-700',
    dot: 'bg-danger',
    description: 'Barang sudah melewati tanggal kedaluwarsa dan tidak layak dijual.',
  },
};

export type StockFilterKey = StockStatusKey | 'ALL' | 'MENDEKATI_KEDALUWARSA' | 'KEDALUWARSA_SEMUA' | 'MENIPIS';

export const STOCK_FILTER_OPTIONS: { value: StockFilterKey; label: string }[] = [
  { value: 'ALL', label: 'Semua status' },
  { value: 'MENIPIS', label: 'Stok menipis (≤ minimum)' },
  { value: 'AMAN', label: 'Stok aman' },
  { value: 'HAMPIR_HABIS', label: 'Hampir habis' },
  { value: 'HABIS', label: 'Stok habis' },
  { value: 'MENUMPUK', label: 'Menumpuk' },
  { value: 'KEDALUWARSA_SEMUA', label: 'Kedaluwarsa / mendekati' },
  { value: 'KEDALUWARSA', label: 'Kedaluwarsa' },
  { value: 'MENDEKATI_KEDALUWARSA', label: 'Mendekati kedaluwarsa' },
];

export function expiryLabel(daysToExpiry: number | null): string {
  if (daysToExpiry === null) return 'Tanpa tanggal kedaluwarsa';
  if (daysToExpiry < 0) return `Kedaluwarsa ${Math.abs(daysToExpiry)} hari lalu`;
  if (daysToExpiry === 0) return 'Kedaluwarsa hari ini';
  return `${daysToExpiry} hari lagi`;
}

export function toPositiveInt(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
