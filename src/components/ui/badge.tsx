import type { ReactNode } from 'react';
import { cn, STOCK_STATUS_META, type StockStatusKey } from '@/lib/utils';
import { ORDER_STATUS_META } from '@/lib/orders';
import { ROLE_META, type Role } from '@/lib/roles';
import type { ForecastUrgency, PurchaseOrderStatus } from '@/types/stoqo';

export type BadgeTone = 'neutral' | 'primary' | 'accent' | 'success' | 'warning' | 'danger' | 'info';

const TONES: Record<BadgeTone, string> = {
  neutral: 'border-line-strong bg-inset text-ink-2',
  primary: 'border-primary-100 bg-primary-50 text-primary-700',
  accent: 'border-accent-100 bg-accent-50 text-accent-600',
  success: 'border-success-line bg-success-soft text-success-700',
  warning: 'border-warning-line bg-warning-soft text-warning-700',
  danger: 'border-danger-line bg-danger-soft text-danger-700',
  info: 'border-accent-100 bg-accent-50 text-accent-600',
};

export function Badge({
  tone = 'neutral',
  children,
  className,
  withDot = false,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
  withDot?: boolean;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill border px-2.5 py-0.5 text-xs font-semibold leading-5',
        TONES[tone],
        className
      )}
    >
      {withDot ? <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

export function StockStatusBadge({ status, className }: { status: StockStatusKey; className?: string }) {
  const meta = STOCK_STATUS_META[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill border px-2.5 py-0.5 text-xs font-semibold leading-5',
        meta.pill,
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} aria-hidden="true" />
      {meta.label}
    </span>
  );
}

const URGENCY_TONE: Record<ForecastUrgency, BadgeTone> = {
  KRITIS: 'danger',
  TINGGI: 'warning',
  SEDANG: 'accent',
  AMAN: 'success',
};

export function UrgencyBadge({ urgency, label, className }: { urgency: ForecastUrgency; label?: string; className?: string }) {
  return (
    <Badge tone={URGENCY_TONE[urgency]} withDot className={className}>
      {label ?? urgency}
    </Badge>
  );
}

export function OrderStatusBadge({ status, className }: { status: PurchaseOrderStatus; className?: string }) {
  const meta = ORDER_STATUS_META[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill border px-2.5 py-0.5 text-xs font-semibold leading-5',
        meta.pill,
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} aria-hidden="true" />
      {meta.label}
    </span>
  );
}

export function RoleBadge({ role, className }: { role: Role; className?: string }) {
  const meta = ROLE_META[role];
  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-pill border px-2.5 py-0.5 text-xs font-semibold leading-5',
        meta.badgeClass,
        className
      )}
    >
      {meta.label}
    </span>
  );
}
