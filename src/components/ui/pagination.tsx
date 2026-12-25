'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Pagination({
  page,
  pageCount,
  total,
  pageSize,
  onPageChange,
  className,
}: {
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  className?: string;
}) {
  if (total <= 0) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);
  const pages: (number | 'ellipsis')[] = [];
  const maxButtons = 5;

  if (pageCount <= maxButtons + 2) {
    for (let i = 1; i <= pageCount; i += 1) pages.push(i);
  } else {
    pages.push(1);
    const left = Math.max(2, page - 1);
    const right = Math.min(pageCount - 1, page + 1);
    if (left > 2) pages.push('ellipsis');
    for (let i = left; i <= right; i += 1) pages.push(i);
    if (right < pageCount - 1) pages.push('ellipsis');
    pages.push(pageCount);
  }

  return (
    <div className={cn('flex flex-col items-center justify-between gap-3 sm:flex-row', className)}>
      <p className="text-sm text-ink-2">
        Menampilkan <span className="font-semibold text-ink tabular">{start}</span>–
        <span className="font-semibold text-ink tabular">{end}</span> dari{' '}
        <span className="font-semibold text-ink tabular">{total}</span> data
      </p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          className="inline-flex h-9 w-9 items-center justify-center rounded-control border border-line-strong bg-white text-ink-2 transition-colors hover:bg-inset hover:text-ink disabled:pointer-events-none disabled:opacity-40"
          aria-label="Halaman sebelumnya"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        {pages.map((item, index) =>
          item === 'ellipsis' ? (
            <span key={`e-${index}`} className="px-1 text-sm text-ink-3" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              onClick={() => onPageChange(item)}
              aria-current={item === page ? 'page' : undefined}
              aria-label={`Halaman ${item}`}
              className={cn(
                'inline-flex h-9 min-w-9 items-center justify-center rounded-control px-2 text-sm font-semibold transition-colors tabular',
                item === page
                  ? 'bg-primary text-white shadow-primary'
                  : 'border border-transparent text-ink-2 hover:border-line-strong hover:bg-inset hover:text-ink'
              )}
            >
              {item}
            </button>
          )
        )}
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pageCount}
          className="inline-flex h-9 w-9 items-center justify-center rounded-control border border-line-strong bg-white text-ink-2 transition-colors hover:bg-inset hover:text-ink disabled:pointer-events-none disabled:opacity-40"
          aria-label="Halaman berikutnya"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
