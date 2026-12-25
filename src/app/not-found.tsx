import Link from 'next/link';
import { ArrowLeft, Compass, LayoutDashboard } from 'lucide-react';
import { StoqoLogo } from '@/components/brand';
import { buttonStyles } from '@/components/ui/button';

export default function NotFound() {
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-canvas px-5 py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-primary-100/70 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -left-20 h-80 w-80 rounded-full bg-accent-100/60 blur-3xl"
      />

      <div className="relative w-full max-w-lg">
        <div className="mb-8 flex justify-center">
          <Link href="/dashboard" aria-label="Stoqo — kembali ke dasbor" className="rounded-control">
            <StoqoLogo subtitle={false} />
          </Link>
        </div>

        <section className="rounded-panel border border-line bg-white p-7 text-center shadow-panel sm:p-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-50 text-primary">
            <Compass className="h-8 w-8" aria-hidden="true" />
          </div>
          <p className="mt-5 text-6xl font-extrabold leading-none tracking-[-0.04em] text-primary">404</p>
          <h1 className="mt-4 text-2xl font-bold tracking-[-0.02em] text-ink">Halaman tidak ditemukan</h1>
          <p className="mx-auto mt-2 max-w-sm text-base leading-relaxed text-ink-2">
            Alamat yang Anda tuju mungkin salah ketik, sudah dipindahkan, atau tidak tersedia untuk peran akun Anda.
          </p>

          <div className="mt-7 flex flex-col justify-center gap-2.5 sm:flex-row">
            <Link href="/dashboard" className={buttonStyles({ size: 'lg' })}>
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              Kembali ke Dasbor
            </Link>
            <Link href="/login" className={buttonStyles({ variant: 'secondary', size: 'lg' })}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Halaman Masuk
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
