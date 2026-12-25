import type { ReactNode } from 'react';
import Link from 'next/link';
import { AlertCircle, ChevronRight, Inbox, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      role="status"
      aria-label="Memuat"
      className={cn('inline-block h-5 w-5 animate-spin rounded-full border-2 border-primary/25 border-t-primary', className)}
    />
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton', className)} aria-hidden="true" />;
}

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="min-w-0 max-w-3xl">
        {eyebrow ? (
          <div className="mb-2.5 inline-flex max-w-full items-center gap-2 rounded-pill border border-primary-100 bg-primary-50/80 px-3 py-1 text-xs font-bold text-primary-700">
            <span className="shrink-0 [&>svg]:h-3.5 [&>svg]:w-3.5">{eyebrow}</span>
          </div>
        ) : null}
        <h1 className="text-[1.7rem] font-extrabold leading-[1.15] tracking-[-0.03em] text-ink sm:text-[2.1rem]">{title}</h1>
        {description ? <p className="mt-2 max-w-2xl text-md leading-relaxed text-ink-2">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-5 py-12 text-center', className)}>
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-50 text-primary" aria-hidden="true">
        {icon ?? <Inbox className="h-6 w-6" />}
      </div>
      <h3 className="text-md font-bold text-ink">{title}</h3>
      {description ? <p className="mt-1 max-w-md text-sm leading-relaxed text-ink-2">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = 'Terjadi kendala saat memuat data',
  description = 'Periksa koneksi Anda lalu coba muat ulang halaman.',
  onRetry,
  action,
  className,
}: {
  title?: string;
  description?: ReactNode;
  onRetry?: () => void;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-card border border-danger-line bg-danger-soft/50 px-5 py-10 text-center',
        className
      )}
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-danger" aria-hidden="true">
        <AlertCircle className="h-6 w-6" />
      </div>
      <h3 className="text-md font-bold text-ink">{title}</h3>
      <p className="mt-1 max-w-md text-sm leading-relaxed text-ink-2">{description}</p>
      {onRetry || action ? (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {onRetry ? (
            <Button variant="secondary" size="sm" onClick={onRetry}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Coba lagi
            </Button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}

export function InfoNote({
  tone = 'info',
  children,
  className,
  icon,
}: {
  tone?: 'info' | 'warning' | 'neutral' | 'primary';
  children: ReactNode;
  className?: string;
  icon?: ReactNode;
}) {
  const styles = {
    info: 'border-accent-100 bg-accent-50/70 text-[#1e3a6e]',
    warning: 'border-warning-line bg-warning-soft/70 text-[#6b4200]',
    neutral: 'border-line bg-inset text-ink-2',
    primary: 'border-primary-100 bg-primary-50/80 text-primary-700',
  }[tone];
  return (
    <div className={cn('flex items-start gap-2.5 rounded-panel border px-3.5 py-3 text-sm leading-relaxed', styles, className)}>
      {icon ? <span className="mt-0.5 shrink-0" aria-hidden="true">{icon}</span> : null}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'primary',
  footer,
  className,
  href,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'accent';
  footer?: ReactNode;
  className?: string;
  /** Bila diisi, seluruh kartu menjadi tautan yang bisa diklik ke halaman tujuan. */
  href?: string;
}) {
  const toneStyles = {
    primary: { icon: 'bg-primary-50 text-primary ring-primary-100', wash: 'from-primary-50/90' },
    success: { icon: 'bg-success-soft text-success ring-success-line', wash: 'from-success-soft/90' },
    warning: { icon: 'bg-warning-soft text-warning ring-warning-line', wash: 'from-warning-soft/90' },
    danger: { icon: 'bg-danger-soft text-danger ring-danger-line', wash: 'from-danger-soft/90' },
    accent: { icon: 'bg-accent-50 text-accent ring-accent-100', wash: 'from-accent-50/90' },
  }[tone];
  const body = (
    <>
      <div
        className={cn('pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b to-transparent', toneStyles.wash)}
        aria-hidden="true"
      />
      <div className="relative flex items-start justify-between gap-3">
        <p className={cn('text-sm font-semibold text-ink-2', href && 'transition-colors group-hover:text-primary')}>{label}</p>
        {icon ? (
          <span
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset transition-transform duration-200 group-hover:scale-105',
              toneStyles.icon
            )}
            aria-hidden="true"
          >
            {icon}
          </span>
        ) : null}
      </div>
      <div className="relative mt-2 flex items-baseline justify-between gap-2 text-2xl font-extrabold tracking-[-0.02em] text-ink tabular">
        <span>{value}</span>
        {href ? (
          <ChevronRight
            className="h-4 w-4 shrink-0 self-center text-ink-3 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-primary"
            aria-hidden="true"
          />
        ) : null}
      </div>
      {hint ? <div className="relative mt-1 text-sm text-ink-2">{hint}</div> : null}
      {footer ? <div className="relative mt-3 border-t border-line pt-3">{footer}</div> : null}
    </>
  );
  const cardClass = cn(
    'group relative overflow-hidden rounded-card border border-line bg-surface p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-popover',
    className
  );
  if (href) {
    return (
      <Link
        href={href}
        className={cn(cardClass, 'block focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/25')}
      >
        {body}
      </Link>
    );
  }
  return <div className={cardClass}>{body}</div>;
}
