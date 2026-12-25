'use client';

import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, LockKeyhole, LogIn, UserRound } from 'lucide-react';
import { apiFetch, getErrorMessage, zodFieldErrors } from '@/lib/client';
import { loginSchema } from '@/lib/validations';
import { cn } from '@/lib/utils';
import { CarrefourLogo, StoqoLogo } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { Field, FormError } from '@/components/ui/field';

const DEMO_ACCOUNTS = [
  { role: 'ADMIN', roleLabel: 'Admin Sistem', email: 'admin@stoqo.id', password: 'admin123' },
  { role: 'MANAGER', roleLabel: 'Manajer Toko', email: 'manajer@stoqo.id', password: 'manajer123' },
  { role: 'WAREHOUSE', roleLabel: 'Admin Gudang', email: 'gudang@stoqo.id', password: 'gudang123' },
  { role: 'PURCHASING', roleLabel: 'Tim Pengadaan', email: 'pengadaan@stoqo.id', password: 'pengadaan123' },
] as const;

export function LoginForm({ next }: { next: string }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedDemo, setSelectedDemo] = useState<string | null>(null);

  function applyDemo(account: (typeof DEMO_ACCOUNTS)[number]) {
    setIdentifier(account.email);
    setPassword(account.password);
    setSelectedDemo(account.role);
    setErrors({});
    setFormError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setFormError(null);

    const parsed = loginSchema.safeParse({ identifier, password });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      const data = await apiFetch<{ user: { name: string }; redirectTo: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      const destination = next && next !== '/login' ? next : data.redirectTo || '/dashboard';
      window.location.assign(destination);
    } catch (error) {
      setFormError(getErrorMessage(error));
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-dvh bg-surface lg:grid-cols-[1.02fr_1fr]">
      {/* Panel merek — indigo gelap dengan aksen ungu & biru */}
      <aside
        className="relative hidden overflow-hidden bg-sidebar text-white lg:flex lg:flex-col lg:px-12 lg:py-10 xl:px-16"
        aria-label="Tentang Stoqo untuk Carrefour"
      >
        <div
          className="pointer-events-none absolute inset-0"
          aria-hidden="true"
          style={{
            backgroundImage:
              'radial-gradient(900px 560px at 112% -12%, rgba(91,79,224,0.55), transparent 62%), radial-gradient(760px 540px at -18% 112%, rgba(37,99,235,0.36), transparent 64%)',
          }}
        />

        <div className="relative">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <StoqoLogo variant="dark" />
            <span className="h-8 w-px bg-white/20" aria-hidden="true" />
            <CarrefourLogo variant="dark" />
          </div>
        </div>

        <div className="relative flex flex-1 items-center py-10">
          <div className="max-w-[560px]">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/50">Sistem internal persediaan Carrefour</p>
            <h1 className="mt-4 text-balance text-4xl font-extrabold leading-[1.1] tracking-[-0.03em] xl:text-[3.4rem]">
              Kelola Stok,
              <br />
              <span className="bg-gradient-to-r from-[#c7bfff] via-white to-[#9cc2ff] bg-clip-text text-transparent">Lebih Mudah!</span>
            </h1>
          </div>
        </div>

        <div className="relative text-xs text-white/45">
          Prototipe internal · Data contoh (simulasi) · Prediksi memakai metode statistik, bukan AI generatif
        </div>
      </aside>

      {/* Panel formulir */}
      <main className="flex min-h-dvh flex-col">
        {/* Strip merek untuk ponsel & tablet */}
        <div
          className="relative overflow-hidden bg-sidebar px-5 pb-6 pt-6 text-white lg:hidden"
          style={{
            backgroundImage:
              'radial-gradient(520px 320px at 115% -25%, rgba(91,79,224,0.6), transparent 66%), radial-gradient(380px 280px at -20% 125%, rgba(37,99,235,0.35), transparent 66%)',
          }}
        >
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
            <StoqoLogo variant="dark" compact subtitle={false} />
            <span className="h-7 w-px bg-white/20" aria-hidden="true" />
            <CarrefourLogo variant="dark" />
          </div>
          <h1 className="mt-5 text-2xl font-extrabold tracking-[-0.02em]">
            Kelola Stok, <span className="text-[#c7bfff]">Lebih Mudah!</span>
          </h1>
        </div>

        <div className="flex flex-1 items-center justify-center px-4 pb-8 pt-8 sm:px-8 lg:pb-10 lg:pt-28 xl:pt-32">
          <div className="w-full max-w-[440px]">
            <div className="mb-6">
              <h2 className="text-2xl font-extrabold tracking-[-0.02em] text-ink">Masuk ke akun Anda</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
                Gunakan email atau nama pengguna yang diberikan Admin Sistem.
              </p>
            </div>

            <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
              <FormError message={formError} />

              <Field label="Email atau nama pengguna" htmlFor="login-identifier" error={errors.identifier} required>
                <div className="relative">
                  <UserRound
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3"
                    aria-hidden="true"
                  />
                  <input
                    id="login-identifier"
                    name="identifier"
                    type="text"
                    inputMode="email"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="nama@stoqo.id atau nama pengguna"
                    value={identifier}
                    onChange={(event) => {
                      setIdentifier(event.target.value);
                      setSelectedDemo(null);
                      if (errors.identifier) setErrors((current) => ({ ...current, identifier: '' }));
                    }}
                    aria-invalid={Boolean(errors.identifier)}
                    aria-describedby={errors.identifier ? 'login-identifier-error' : undefined}
                    className="field-input pl-10"
                    disabled={loading}
                  />
                </div>
              </Field>

              <Field label="Kata sandi" htmlFor="login-password" error={errors.password} required>
                <div className="relative">
                  <LockKeyhole
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3"
                    aria-hidden="true"
                  />
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Masukkan kata sandi"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setSelectedDemo(null);
                      if (errors.password) setErrors((current) => ({ ...current, password: '' }));
                    }}
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={errors.password ? 'login-password-error' : undefined}
                    className="field-input pl-10 pr-11"
                    disabled={loading}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-inset hover:text-ink"
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
              </Field>

              <Button type="submit" size="lg" loading={loading} className="mt-1 w-full">
                {loading ? 'Memeriksa akun…' : 'Masuk'}
                {!loading ? <LogIn className="h-4 w-4" aria-hidden="true" /> : null}
              </Button>
            </form>

            <section className="mt-7" aria-labelledby="demo-accounts-title">
              <h3 id="demo-accounts-title" className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">
                Akun demo · klik untuk mengisi
              </h3>
              <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {DEMO_ACCOUNTS.map((account) => {
                  const active = selectedDemo === account.role;
                  return (
                    <button
                      key={account.role}
                      type="button"
                      onClick={() => applyDemo(account)}
                      aria-pressed={active}
                      title={`${account.roleLabel} · ${account.email}`}
                      className={cn(
                        'inline-flex items-center justify-center whitespace-nowrap rounded-full px-2 py-2 text-[11px] font-semibold leading-none transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/25 sm:py-1.5',
                        active ? 'bg-primary text-white' : 'bg-primary-50 text-primary-700 hover:bg-primary-100'
                      )}
                      disabled={loading}
                    >
                      {account.roleLabel}
                    </button>
                  );
                })}
              </div>
            </section>

            <p className="mt-7 text-center text-[11px] leading-relaxed text-ink-3">
              Stoqo · Prototipe internal Carrefour · Data contoh (simulasi)
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
