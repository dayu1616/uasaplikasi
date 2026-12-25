import { cn } from '@/lib/utils';

/**
 * Identitas visual Stoqo & Carrefour.
 * Lambang Carrefour di bawah ini adalah ilustrasi vektor sederhana (merah & biru)
 * untuk kebutuhan antarmuka prototipe internal, bukan file logo resmi.
 */

export function StoqoLogo({
  variant = 'dark',
  compact = false,
  subtitle = true,
  className,
}: {
  variant?: 'dark' | 'light';
  compact?: boolean;
  subtitle?: boolean;
  className?: string;
}) {
  return (
    <span className={cn('flex min-w-0 flex-col', className)}>
      <span
        className={cn(
          'font-extrabold leading-none tracking-[-0.03em]',
          compact ? 'text-xl' : 'text-[1.55rem]',
          variant === 'dark' ? 'text-white' : 'text-ink'
        )}
      >
        Stoqo
      </span>
      {subtitle ? (
        <span
          className={cn(
            'mt-1 text-[0.6875rem] font-semibold uppercase tracking-[0.12em]',
            variant === 'dark' ? 'text-white/60' : 'text-ink-3'
          )}
        >
          Smart Stock Management
        </span>
      ) : null}
    </span>
  );
}

/** Lambang Carrefour bergaya ilustrasi: dua sisi berlian merah & biru membentuk huruf C. */
export function CarrefourMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn('h-7 w-7 shrink-0', className)} aria-hidden="true">
      <path d="M20 2 3 12.5 8.5 20 3 27.5 20 38 24.6 31.7 12.7 20 24.6 8.3Z" fill="#E1251B" />
      <path d="M20 2 37 12.5 31.5 20 37 27.5 20 38 15.4 31.7 27.3 20 15.4 8.3Z" fill="#004E9F" />
      <circle cx="20" cy="20" r="4.6" fill="#FFFFFF" />
      <path d="M20 2 24.6 8.3 15.4 8.3Z" fill="#004E9F" />
      <path d="M24.6 31.7 20 38 15.4 31.7Z" fill="#E1251B" />
    </svg>
  );
}

export function CarrefourLogo({
  variant = 'dark',
  showMark = true,
  className,
  markClassName,
}: {
  variant?: 'dark' | 'light';
  showMark?: boolean;
  className?: string;
  markClassName?: string;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      {showMark ? <CarrefourMark className={markClassName} /> : null}
      <span
        className={cn(
          'text-[1.05rem] font-extrabold leading-none tracking-[-0.03em]',
          variant === 'dark' ? 'text-white' : 'text-carrefour-blue'
        )}
      >
        Carrefour
      </span>
    </span>
  );
}

/** Kunci merek gabungan: Carrefour × Stoqo */
export function BrandLockup({ variant = 'dark', className }: { variant?: 'dark' | 'light'; className?: string }) {
  const divider = variant === 'dark' ? 'bg-white/20' : 'bg-line-strong';
  return (
    <div className={cn('flex flex-col gap-2.5', className)}>
      <CarrefourLogo variant={variant} />
      <div className="flex items-center gap-3">
        <span className={cn('h-8 w-px', divider)} aria-hidden="true" />
        <StoqoLogo variant={variant} compact />
      </div>
    </div>
  );
}
