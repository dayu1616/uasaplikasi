'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, LayoutDashboard, RotateCcw } from 'lucide-react';
import { StoqoLogo } from '@/components/brand';
import { Button, buttonStyles } from '@/components/ui/button';

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Stoqo — kesalahan halaman:', error);
  }, [error]);

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-canvas px-5 py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-danger-soft/80 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -left-20 h-80 w-80 rounded-full bg-primary-100/60 blur-3xl"
      />

      <div className="relative w-full max-w-lg">
        <div className="mb-8 flex justify-center">
          <Link href="/dashboard" aria-label="Stoqo — kembali ke dasbor" className="rounded-control">
            <StoqoLogo subtitle={false} />
          </Link>
        </div>

        <section
          role="alert"
          className="rounded-panel border border-line bg-white p-7 text-center shadow-panel sm:p-10"
        >
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-danger-soft text-danger">
            <AlertTriangle className="h-8 w-8" aria-hidden="true" />
          </div>
          <h1 className="mt-5 text-2xl font-bold tracking-[-0.02em] text-ink">Terjadi kesalahan</h1>
          <p className="mx-auto mt-2 max-w-sm text-base leading-relaxed text-ink-2">
            Halaman ini gagal dimuat. Coba muat ulang terlebih dahulu; jika masih berlanjut, kembali ke dasbor atau
            hubungi Admin Sistem.
          </p>
          {error.digest ? (
            <p className="mt-3 inline-flex items-center rounded-pill border border-line bg-inset px-3 py-1 text-2xs font-semibold text-ink-3">
              Kode kesalahan: {error.digest}
            </p>
          ) : null}

          <div className="mt-7 flex flex-col justify-center gap-2.5 sm:flex-row">
            <Button size="lg" onClick={() => reset()}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Coba Lagi
            </Button>
            <Link href="/dashboard" className={buttonStyles({ variant: 'secondary', size: 'lg' })}>
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              Kembali ke Dasbor
            </Link>
          </div>
        </section>

        <p className="mt-6 text-center text-xs text-ink-3">
          Stoqo · Smart Stock Management — Kelola Stok, Lebih Mudah!
        </p>
      </div>
    </main>
  );
}
