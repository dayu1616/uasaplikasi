'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  Info,
  Loader2,
  RefreshCw,
  SearchX,
} from 'lucide-react';
import { apiFetch, getErrorMessage } from '@/lib/client';
import { resolveNotificationLink } from '@/lib/notification-links';
import type { Role } from '@/lib/roles';
import { cn, formatDateTime, formatRelativeTime } from '@/lib/utils';
import type { NotificationCounts, NotificationDTO, NotificationSeverity } from '@/types/stoqo';
import { PageHeader, EmptyState, InfoNote } from '@/components/ui/misc';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';

type FilterKey = 'ALL' | 'UNREAD' | NotificationSeverity;

interface NotificationsPayload {
  items: NotificationDTO[];
  counts: NotificationCounts;
}

const PAGE_STEP = 12;

const SEVERITY_META: Record<
  NotificationSeverity,
  {
    label: string;
    Icon: typeof Info;
    iconWrap: string;
    chipActive: string;
    bar: string;
  }
> = {
  CRITICAL: {
    label: 'Kritis',
    Icon: AlertCircle,
    iconWrap: 'bg-danger-soft text-danger',
    chipActive: 'border-danger bg-danger text-white',
    bar: 'bg-danger',
  },
  WARNING: {
    label: 'Peringatan',
    Icon: AlertTriangle,
    iconWrap: 'bg-warning-soft text-warning',
    chipActive: 'border-warning bg-warning text-white',
    bar: 'bg-warning-bright',
  },
  SUCCESS: {
    label: 'Sukses',
    Icon: CheckCircle2,
    iconWrap: 'bg-success-soft text-success',
    chipActive: 'border-success bg-success text-white',
    bar: 'bg-success',
  },
  INFO: {
    label: 'Info',
    Icon: Info,
    iconWrap: 'bg-accent-50 text-accent',
    chipActive: 'border-accent bg-accent text-white',
    bar: 'bg-accent',
  },
};

const SEVERITY_ORDER: NotificationSeverity[] = ['CRITICAL', 'WARNING', 'SUCCESS', 'INFO'];

function safeLink(link: string | null): string | null {
  if (!link) return null;
  return link.startsWith('/') && !link.startsWith('//') ? link : null;
}

function emitUnread(unread: number) {
  window.dispatchEvent(new CustomEvent<number>('stoqo:unread', { detail: unread }));
}

export function NotificationsView({ initialData, role }: { initialData: NotificationsPayload; role: Role }) {
  const router = useRouter();
  const toast = useToast();
  /** Tautan yang sudah disesuaikan dengan izin peran pengguna. */
  const itemLink = useCallback(
    (item: NotificationDTO) => resolveNotificationLink(safeLink(item.link), role, item.productId),
    [role]
  );

  const [items, setItems] = useState<NotificationDTO[]>(initialData.items);
  const [counts, setCounts] = useState<NotificationCounts>(initialData.counts);
  const [filter, setFilter] = useState<FilterKey>('ALL');
  const [visible, setVisible] = useState(PAGE_STEP);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const filtered = useMemo(() => {
    if (filter === 'ALL') return items;
    if (filter === 'UNREAD') return items.filter((item) => !item.readAt);
    return items.filter((item) => item.severity === filter);
  }, [items, filter]);

  const shown = filtered.slice(0, visible);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const payload = await apiFetch<NotificationsPayload>('/api/notifications');
      setItems(payload.items);
      setCounts(payload.counts);
      emitUnread(payload.counts.unread);
      toast.success('Daftar notifikasi diperbarui.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setRefreshing(false);
    }
  }, [toast]);

  async function markOneRead(item: NotificationDTO): Promise<boolean> {
    if (item.readAt) return true;
    try {
      const result = await apiFetch<{ unread: number }>(`/api/notifications/${item.id}`, { method: 'PATCH' });
      const nowIso = new Date().toISOString();
      setItems((current) => current.map((row) => (row.id === item.id ? { ...row, readAt: nowIso } : row)));
      setCounts((current) => ({ ...current, unread: result.unread }));
      emitUnread(result.unread);
      return true;
    } catch (error) {
      toast.error(getErrorMessage(error, 'Notifikasi gagal ditandai sudah dibaca.'));
      return false;
    }
  }

  async function handleOpen(item: NotificationDTO) {
    if (pendingId) return;
    const link = itemLink(item);
    if (!item.readAt) {
      setPendingId(item.id);
      try {
        await markOneRead(item);
      } finally {
        setPendingId(null);
      }
    }
    if (link) router.push(link);
  }

  async function handleMarkRead(item: NotificationDTO) {
    if (pendingId || item.readAt) return;
    setPendingId(item.id);
    try {
      const ok = await markOneRead(item);
      if (ok) toast.success('Notifikasi ditandai sudah dibaca.');
    } finally {
      setPendingId(null);
    }
  }

  async function handleMarkAll() {
    if (markingAll || counts.unread === 0) return;
    setMarkingAll(true);
    try {
      const payload = await apiFetch<NotificationsPayload>('/api/notifications/read-all', { method: 'POST' });
      setItems(payload.items);
      setCounts(payload.counts);
      setVisible(PAGE_STEP);
      emitUnread(payload.counts.unread);
      toast.success('Semua notifikasi ditandai sudah dibaca.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setMarkingAll(false);
    }
  }

  function selectFilter(next: FilterKey) {
    setFilter(next);
    setVisible(PAGE_STEP);
  }

  const chips: { key: FilterKey; label: string; count: number; activeClass: string; icon?: typeof Info }[] = [
    { key: 'ALL', label: 'Semua', count: counts.total, activeClass: 'border-primary bg-primary text-white' },
    { key: 'UNREAD', label: 'Belum dibaca', count: counts.unread, activeClass: 'border-primary bg-primary text-white' },
    ...SEVERITY_ORDER.map((severity) => ({
      key: severity as FilterKey,
      label: SEVERITY_META[severity].label,
      count: counts[severity.toLowerCase() as 'critical' | 'warning' | 'success' | 'info'],
      activeClass: SEVERITY_META[severity].chipActive,
      icon: SEVERITY_META[severity].Icon,
    })),
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={
          <>
            <Bell className="h-4 w-4" aria-hidden="true" />
            Pusat peringatan &amp; aktivitas
          </>
        }
        title="Notifikasi"
        description="Peringatan stok, kedaluwarsa, pembaruan pesanan, dan aktivitas gudang yang relevan untuk peran Anda."
        actions={
          <>
            <Button variant="secondary" onClick={refresh} loading={refreshing} aria-label="Muat ulang notifikasi">
              {!refreshing ? <RefreshCw className="h-4 w-4" aria-hidden="true" /> : null}
              Muat ulang
            </Button>
            <Button onClick={handleMarkAll} loading={markingAll} disabled={counts.unread === 0}>
              {!markingAll ? <CheckCheck className="h-4 w-4" aria-hidden="true" /> : null}
              Tandai semua dibaca
            </Button>
          </>
        }
      />

      <Card className="overflow-hidden">
        {/* Filter */}
        <div className="flex flex-col gap-3 border-b border-line px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold tracking-[-0.01em] text-ink">Daftar Notifikasi</h2>
              <p className="mt-0.5 text-sm text-ink-2">
                {counts.unread > 0 ? (
                  <>
                    <span className="font-semibold text-primary-700">{counts.unread} belum dibaca</span> dari {counts.total} notifikasi
                  </>
                ) : (
                  <>Semua {counts.total} notifikasi sudah dibaca</>
                )}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-pill border border-line bg-inset px-2.5 py-1 text-2xs font-semibold text-ink-2">
              <span className="h-1.5 w-1.5 rounded-full bg-danger" aria-hidden="true" /> Kritis
              <span className="ml-1.5 h-1.5 w-1.5 rounded-full bg-warning-bright" aria-hidden="true" /> Peringatan
              <span className="ml-1.5 h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" /> Sukses
              <span className="ml-1.5 h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" /> Info
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Saring notifikasi">
            {chips.map((chip) => {
              const active = filter === chip.key;
              const ChipIcon = chip.icon;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => selectFilter(chip.key)}
                  aria-pressed={active}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-pill border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
                    active
                      ? chip.activeClass
                      : 'border-line bg-white text-ink-2 hover:border-line-strong hover:bg-inset hover:text-ink'
                  )}
                >
                  {ChipIcon ? <ChipIcon className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                  {chip.label}
                  <span
                    className={cn(
                      'rounded-pill px-1.5 py-0.5 text-2xs font-bold leading-none tabular',
                      active ? 'bg-white/20 text-white' : 'bg-inset text-ink-2'
                    )}
                  >
                    {chip.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {shown.length === 0 ? (
          <EmptyState
            icon={filter === 'UNREAD' ? <CheckCheck className="h-6 w-6" /> : filter === 'ALL' ? <BellOff className="h-6 w-6" /> : <SearchX className="h-6 w-6" />}
            title={
              filter === 'UNREAD'
                ? 'Semua notifikasi sudah dibaca'
                : filter === 'ALL'
                  ? 'Belum ada notifikasi'
                  : `Tidak ada notifikasi ${SEVERITY_META[filter].label.toLowerCase()}`
            }
            description={
              filter === 'UNREAD'
                ? 'Tidak ada notifikasi baru yang menunggu. Peringatan stok terbaru akan muncul otomatis di sini.'
                : filter === 'ALL'
                  ? 'Peringatan stok habis, hampir habis, kedaluwarsa, dan pembaruan pesanan akan muncul di halaman ini.'
                  : 'Coba pilih filter lain untuk melihat notifikasi lainnya.'
            }
            action={
              filter !== 'ALL' ? (
                <Button variant="secondary" size="sm" onClick={() => selectFilter('ALL')}>
                  Lihat semua notifikasi
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ul className="divide-y divide-line" aria-label="Daftar notifikasi">
            {shown.map((item) => {
              const meta = SEVERITY_META[item.severity];
              const Icon = meta.Icon;
              const unread = !item.readAt;
              const busy = pendingId === item.id;
              const link = itemLink(item);
              return (
                <li key={item.id} className={cn('relative flex items-start gap-2 px-3 py-3.5 transition-colors sm:px-5', unread ? 'bg-primary-50/40' : 'bg-white')}>
                  {unread ? <span className={cn('absolute inset-y-0 left-0 w-1', meta.bar)} aria-hidden="true" /> : null}
                  <button
                    type="button"
                    onClick={() => void handleOpen(item)}
                    disabled={busy}
                    className="group flex min-w-0 flex-1 items-start gap-3 rounded-panel px-1.5 py-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 disabled:cursor-wait sm:px-2"
                    aria-label={`${unread ? 'Belum dibaca: ' : ''}${item.title}${link ? '. Buka halaman terkait' : ''}`}
                  >
                    <span className={cn('mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', meta.iconWrap)} aria-hidden="true">
                      {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Icon className="h-5 w-5" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className={cn('text-base leading-snug text-ink', unread ? 'font-bold' : 'font-semibold')}>{item.title}</span>
                        <span className={cn('rounded-pill px-2 py-0.5 text-2xs font-bold', meta.iconWrap)}>{meta.label}</span>
                        {unread ? (
                          <span className="inline-flex items-center gap-1 text-2xs font-bold text-primary-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
                            Belum dibaca
                          </span>
                        ) : null}
                      </span>
                      <span className="mt-1 block text-sm leading-relaxed text-ink-2">{item.message}</span>
                      <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-ink-3">
                        <span title={`${formatDateTime(item.createdAt)} WIB`}>{formatRelativeTime(item.createdAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDateTime(item.createdAt)}</span>
                        {link ? (
                          <span className="inline-flex items-center gap-0.5 font-semibold text-primary opacity-100 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-visible:opacity-100">
                            Buka halaman terkait
                            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </button>
                  {unread ? (
                    <button
                      type="button"
                      onClick={() => void handleMarkRead(item)}
                      disabled={busy}
                      aria-label={`Tandai "${item.title}" sudah dibaca`}
                      title="Tandai sudah dibaca"
                      className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-control border border-line bg-white text-ink-2 transition-colors hover:border-primary-100 hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 disabled:opacity-50"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}

        {filtered.length > visible ? (
          <div className="flex flex-col items-center gap-1.5 border-t border-line bg-inset/50 px-4 py-4">
            <Button variant="secondary" size="sm" onClick={() => setVisible((value) => value + PAGE_STEP)}>
              Tampilkan lebih banyak
            </Button>
            <p className="text-2xs text-ink-3 tabular">
              Menampilkan {shown.length} dari {filtered.length} notifikasi
            </p>
          </div>
        ) : null}
      </Card>

      <InfoNote tone="neutral" icon={<Info className="h-4 w-4" />}>
        <span className="font-semibold text-ink">Cara kerja notifikasi:</span> peringatan stok habis, hampir habis, menumpuk, dan kedaluwarsa
        dibuat otomatis dari kondisi persediaan terkini serta pengaturan sistem. Peringatan yang kondisinya sudah teratasi otomatis ditandai
        terbaca. Notifikasi aktivitas pesanan dan penjualan dibuat saat transaksi tercatat. Seluruh data adalah data contoh (simulasi).
      </InfoNote>
    </div>
  );
}
