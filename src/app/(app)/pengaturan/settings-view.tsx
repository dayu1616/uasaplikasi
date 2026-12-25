'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  BellRing,
  Check,
  Info,
  KeyRound,
  LogOut,
  Minus,
  Save,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
} from 'lucide-react';
import { ApiClientError, apiFetch, getErrorMessage, zodFieldErrors } from '@/lib/client';
import { ALL_ROLES, ROLE_META, can, type Permission, type Role } from '@/lib/roles';
import { cn, formatDateOnly, getInitials } from '@/lib/utils';
import { changePasswordSchema, profileUpdateSchema, settingsSchema } from '@/lib/validations';
import type { AppSettingsDTO, SessionUserDTO } from '@/types/stoqo';
import { PageHeader, InfoNote } from '@/components/ui/misc';
import { Card } from '@/components/ui/card';
import { RoleBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, FormError } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { LogoutButton } from '@/components/layout/logout-button';
import { BrandLockup, CarrefourMark } from '@/components/brand';

const PERMISSION_ROWS: { permission: Permission; label: string }[] = [
  { permission: 'products.view', label: 'Melihat data barang & detail stok' },
  { permission: 'products.create', label: 'Menambah barang baru' },
  { permission: 'products.edit', label: 'Mengubah data barang' },
  { permission: 'products.delete', label: 'Menghapus barang' },
  { permission: 'stock.manage', label: 'Mencatat stok masuk, keluar, dan penyesuaian' },
  { permission: 'sales.record', label: 'Mencatat penjualan' },
  { permission: 'forecast.view', label: 'Melihat prediksi stok & rekomendasi pesanan' },
  { permission: 'orders.view', label: 'Melihat daftar pesanan' },
  { permission: 'orders.create', label: 'Membuat pesanan ke supplier' },
  { permission: 'orders.approve', label: 'Menyetujui pesanan' },
  { permission: 'orders.cancel', label: 'Membatalkan pesanan' },
  { permission: 'orders.receive', label: 'Menandai pesanan diterima' },
  { permission: 'reports.view', label: 'Melihat & mengunduh laporan' },
  { permission: 'suppliers.view', label: 'Melihat manajemen pemasok & riwayat pengiriman' },
  { permission: 'stores.view', label: 'Melihat persediaan per gerai' },
  { permission: 'impact.view', label: 'Melihat dashboard dampak bisnis' },
  { permission: 'notifications.view', label: 'Menerima notifikasi persediaan' },
  { permission: 'users.manage', label: 'Mengelola akun pengguna' },
  { permission: 'settings.system', label: 'Mengubah pengaturan sistem' },
];

function clearKey(errors: Record<string, string>, key: string): Record<string, string> {
  if (!errors[key]) return errors;
  const next = { ...errors };
  delete next[key];
  return next;
}

export function SettingsView({ user, settings }: { user: SessionUserDTO; settings: AppSettingsDTO | null }) {
  const router = useRouter();
  const toast = useToast();
  const role = user.role as Role;
  const roleMeta = ROLE_META[role];
  const canManageSystem = can(role, 'settings.system');

  /* --------------------------------- Profil --------------------------------- */
  const [profile, setProfile] = useState({ name: user.name, username: user.username, email: user.email });
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [profileFormError, setProfileFormError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const profileDirty = profile.name !== user.name || profile.username !== user.username || profile.email !== user.email;

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingProfile) return;
    setProfileFormError(null);
    const parsed = profileUpdateSchema.safeParse(profile);
    if (!parsed.success) {
      setProfileErrors(zodFieldErrors(parsed.error));
      return;
    }
    setProfileErrors({});
    setSavingProfile(true);
    try {
      const result = await apiFetch<{ user: SessionUserDTO; message: string }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify(parsed.data),
      });
      setProfile({ name: result.user.name, username: result.user.username, email: result.user.email });
      toast.success(result.message);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError && error.fields) setProfileErrors(error.fields);
      setProfileFormError(getErrorMessage(error));
    } finally {
      setSavingProfile(false);
    }
  }

  /* -------------------------------- Kata sandi ------------------------------- */
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});
  const [passwordFormError, setPasswordFormError] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingPassword) return;
    setPasswordFormError(null);
    const parsed = changePasswordSchema.safeParse({
      currentPassword: passwords.currentPassword,
      newPassword: passwords.newPassword,
    });
    const nextErrors: Record<string, string> = parsed.success ? {} : zodFieldErrors(parsed.error);
    if (passwords.newPassword !== passwords.confirmPassword) {
      nextErrors.confirmPassword = 'Konfirmasi kata sandi belum sama dengan kata sandi baru.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setPasswordErrors(nextErrors);
      return;
    }
    if (!parsed.success) return;
    setPasswordErrors({});
    setSavingPassword(true);
    try {
      const result = await apiFetch<{ message: string }>('/api/profile/password', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      toast.success(result.message);
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (error) {
      if (error instanceof ApiClientError && error.fields) setPasswordErrors(error.fields);
      setPasswordFormError(getErrorMessage(error));
    } finally {
      setSavingPassword(false);
    }
  }

  /* ----------------------------- Pengaturan sistem --------------------------- */
  const [system, setSystem] = useState({
    expiryWarningDays: settings ? String(settings.expiryWarningDays) : '',
    safetyStockBufferPercent: settings ? String(settings.safetyStockBufferPercent) : '',
  });
  const [savedSettings, setSavedSettings] = useState<AppSettingsDTO | null>(settings);
  const [systemErrors, setSystemErrors] = useState<Record<string, string>>({});
  const [systemFormError, setSystemFormError] = useState<string | null>(null);
  const [savingSystem, setSavingSystem] = useState(false);

  async function handleSystemSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingSystem || !canManageSystem) return;
    setSystemFormError(null);
    const localErrors: Record<string, string> = {};
    if (system.expiryWarningDays.trim() === '') localErrors.expiryWarningDays = 'Batas peringatan kedaluwarsa wajib diisi.';
    if (system.safetyStockBufferPercent.trim() === '') localErrors.safetyStockBufferPercent = 'Buffer stok pengaman wajib diisi.';
    if (Object.keys(localErrors).length > 0) {
      setSystemErrors(localErrors);
      return;
    }
    const parsed = settingsSchema.safeParse({
      expiryWarningDays: system.expiryWarningDays,
      safetyStockBufferPercent: system.safetyStockBufferPercent,
    });
    if (!parsed.success) {
      setSystemErrors(zodFieldErrors(parsed.error));
      return;
    }
    setSystemErrors({});
    setSavingSystem(true);
    try {
      const result = await apiFetch<{ settings: AppSettingsDTO; message: string }>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(parsed.data),
      });
      setSavedSettings(result.settings);
      setSystem({
        expiryWarningDays: String(result.settings.expiryWarningDays),
        safetyStockBufferPercent: String(result.settings.safetyStockBufferPercent),
      });
      toast.success(result.message);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError && error.fields) setSystemErrors(error.fields);
      setSystemFormError(getErrorMessage(error));
    } finally {
      setSavingSystem(false);
    }
  }

  const systemDirty = Boolean(
    savedSettings &&
      (system.expiryWarningDays !== String(savedSettings.expiryWarningDays) ||
        system.safetyStockBufferPercent !== String(savedSettings.safetyStockBufferPercent))
  );

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={
          <>
            <Settings2 className="h-4 w-4" aria-hidden="true" />
            Preferensi akun &amp; sistem
          </>
        }
        title="Pengaturan"
        description="Kelola profil dan kata sandi akun Anda, atur parameter sistem bila Anda Admin Sistem, serta lihat ringkasan hak akses tiap peran."
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Profil */}
        <Card className="flex min-w-0 flex-col">
          <div className="flex items-start gap-3 px-5 pt-5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary" aria-hidden="true">
              <UserRound className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold tracking-[-0.01em] text-ink">Profil Saya</h2>
              <p className="mt-0.5 text-sm text-ink-2">Perbarui nama, nama pengguna, dan email yang dipakai untuk masuk.</p>
            </div>
          </div>

          <form onSubmit={handleProfileSubmit} noValidate className="flex flex-1 flex-col gap-4 p-5">
            <FormError message={profileFormError} />

            <div className="flex flex-wrap items-center gap-3 rounded-panel border border-line bg-inset/60 px-4 py-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-base font-bold text-white" aria-hidden="true">
                {getInitials(profile.name || user.name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-bold text-ink">{profile.name || user.name}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-2">
                  <RoleBadge role={role} />
                  <span>Bergabung {formatDateOnly(user.createdAt)}</span>
                </p>
              </div>
            </div>

            <Field label="Nama lengkap" htmlFor="profile-name" error={profileErrors.name} required>
              <input
                id="profile-name"
                type="text"
                value={profile.name}
                onChange={(event) => {
                  setProfile((current) => ({ ...current, name: event.target.value }));
                  setProfileErrors((current) => clearKey(current, 'name'));
                }}
                autoComplete="name"
                maxLength={80}
                aria-invalid={Boolean(profileErrors.name)}
                className="field-input"
                disabled={savingProfile}
              />
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Nama pengguna" htmlFor="profile-username" error={profileErrors.username} required>
                <input
                  id="profile-username"
                  type="text"
                  value={profile.username}
                  onChange={(event) => {
                    setProfile((current) => ({ ...current, username: event.target.value.toLowerCase() }));
                    setProfileErrors((current) => clearKey(current, 'username'));
                  }}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={24}
                  aria-invalid={Boolean(profileErrors.username)}
                  className="field-input"
                  disabled={savingProfile}
                />
              </Field>

              <Field label="Email" htmlFor="profile-email" error={profileErrors.email} required>
                <input
                  id="profile-email"
                  type="email"
                  value={profile.email}
                  onChange={(event) => {
                    setProfile((current) => ({ ...current, email: event.target.value }));
                    setProfileErrors((current) => clearKey(current, 'email'));
                  }}
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={120}
                  aria-invalid={Boolean(profileErrors.email)}
                  className="field-input"
                  disabled={savingProfile}
                />
              </Field>
            </div>

            <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <p className="text-xs text-ink-3">
                {profileDirty ? 'Ada perubahan yang belum disimpan.' : 'Nama dan email baru langsung dipakai di seluruh aplikasi.'}
              </p>
              <Button type="submit" loading={savingProfile}>
                {!savingProfile ? <Save className="h-4 w-4" aria-hidden="true" /> : null}
                Simpan Profil
              </Button>
            </div>
          </form>
        </Card>

        {/* Kata sandi */}
        <Card className="flex min-w-0 flex-col">
          <div className="flex items-start gap-3 px-5 pt-5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-50 text-accent" aria-hidden="true">
              <KeyRound className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold tracking-[-0.01em] text-ink">Ubah Kata Sandi</h2>
              <p className="mt-0.5 text-sm text-ink-2">Gunakan kata sandi yang kuat dan tidak dipakai di aplikasi lain.</p>
            </div>
          </div>

          <form onSubmit={handlePasswordSubmit} noValidate className="flex flex-1 flex-col gap-4 p-5">
            <FormError message={passwordFormError} />

            <Field label="Kata sandi saat ini" htmlFor="password-current" error={passwordErrors.currentPassword} required>
              <input
                id="password-current"
                type="password"
                value={passwords.currentPassword}
                onChange={(event) => {
                  setPasswords((current) => ({ ...current, currentPassword: event.target.value }));
                  setPasswordErrors((current) => clearKey(current, 'currentPassword'));
                }}
                autoComplete="current-password"
                maxLength={120}
                aria-invalid={Boolean(passwordErrors.currentPassword)}
                className="field-input"
                disabled={savingPassword}
              />
            </Field>

            <Field
              label="Kata sandi baru"
              htmlFor="password-new"
              error={passwordErrors.newPassword}
              required
              hint="Minimal 8 karakter serta memuat huruf dan angka. Harus berbeda dari kata sandi saat ini."
            >
              <input
                id="password-new"
                type="password"
                value={passwords.newPassword}
                onChange={(event) => {
                  setPasswords((current) => ({ ...current, newPassword: event.target.value }));
                  setPasswordErrors((current) => clearKey(clearKey(current, 'newPassword'), 'confirmPassword'));
                }}
                autoComplete="new-password"
                maxLength={72}
                aria-invalid={Boolean(passwordErrors.newPassword)}
                className="field-input"
                disabled={savingPassword}
              />
            </Field>

            <Field label="Konfirmasi kata sandi baru" htmlFor="password-confirm" error={passwordErrors.confirmPassword} required>
              <input
                id="password-confirm"
                type="password"
                value={passwords.confirmPassword}
                onChange={(event) => {
                  setPasswords((current) => ({ ...current, confirmPassword: event.target.value }));
                  setPasswordErrors((current) => clearKey(current, 'confirmPassword'));
                }}
                autoComplete="new-password"
                maxLength={72}
                aria-invalid={Boolean(passwordErrors.confirmPassword)}
                className="field-input"
                disabled={savingPassword}
              />
            </Field>

            <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <p className="text-xs leading-relaxed text-ink-3">Anda tetap masuk setelah kata sandi diubah. Gunakan kata sandi baru saat masuk berikutnya.</p>
              <Button type="submit" variant="secondary" loading={savingPassword}>
                {!savingPassword ? <KeyRound className="h-4 w-4" aria-hidden="true" /> : null}
                Simpan Kata Sandi
              </Button>
            </div>
          </form>
        </Card>
      </div>

      {/* Pengaturan sistem — khusus Admin */}
      {canManageSystem && settings ? (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning" aria-hidden="true">
                <SlidersHorizontal className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-lg font-bold tracking-[-0.01em] text-ink">Pengaturan Sistem</h2>
                <p className="mt-0.5 text-sm text-ink-2">Parameter ini berlaku untuk seluruh pengguna dan langsung dipakai pada perhitungan berikutnya.</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-pill border border-warning-line bg-warning-soft px-2.5 py-1 text-2xs font-bold text-warning-700">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Khusus Admin Sistem
            </span>
          </div>

          <form onSubmit={handleSystemSubmit} noValidate className="flex flex-col gap-4 p-5">
            <FormError message={systemFormError} />

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field
                label="Batas peringatan kedaluwarsa"
                htmlFor="setting-expiry"
                error={systemErrors.expiryWarningDays}
                required
                hint="Barang dengan sisa masa simpan kurang dari atau sama dengan nilai ini dianggap “mendekati kedaluwarsa” dan memicu peringatan. Rentang 1–90 hari."
              >
                <div className="relative">
                  <input
                    id="setting-expiry"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={90}
                    step={1}
                    value={system.expiryWarningDays}
                    onChange={(event) => {
                      setSystem((current) => ({ ...current, expiryWarningDays: event.target.value }));
                      setSystemErrors((current) => clearKey(current, 'expiryWarningDays'));
                    }}
                    aria-invalid={Boolean(systemErrors.expiryWarningDays)}
                    className="field-input pr-16 tabular"
                    disabled={savingSystem}
                  />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-3">hari</span>
                </div>
              </Field>

              <Field
                label="Buffer stok pengaman"
                htmlFor="setting-buffer"
                error={systemErrors.safetyStockBufferPercent}
                required
                hint="Tambahan persentase pada stok pengaman prediksi untuk mengantisipasi ketidakpastian permintaan. Rentang 0–50%."
              >
                <div className="relative">
                  <input
                    id="setting-buffer"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={50}
                    step={1}
                    value={system.safetyStockBufferPercent}
                    onChange={(event) => {
                      setSystem((current) => ({ ...current, safetyStockBufferPercent: event.target.value }));
                      setSystemErrors((current) => clearKey(current, 'safetyStockBufferPercent'));
                    }}
                    aria-invalid={Boolean(systemErrors.safetyStockBufferPercent)}
                    className="field-input pr-12 tabular"
                    disabled={savingSystem}
                  />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-3">%</span>
                </div>
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-panel border border-line bg-inset/60 p-4 sm:grid-cols-2">
              <div className="flex items-start gap-2.5">
                <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                <p className="text-sm leading-relaxed text-ink-2">
                  <span className="font-semibold text-ink">Peringatan kedaluwarsa.</span> Dipakai pada status stok, notifikasi otomatis, dashboard,
                  dan prediksi. Nilai tersimpan saat ini:{' '}
                  <span className="font-bold text-ink tabular">{savedSettings?.expiryWarningDays ?? settings.expiryWarningDays} hari</span>.
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <Settings2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <p className="text-sm leading-relaxed text-ink-2">
                  <span className="font-semibold text-ink">Stok pengaman prediksi.</span> Rumus: 1,65 × simpangan baku penjualan × √waktu kirim ×
                  (1 + buffer). Nilai tersimpan saat ini:{' '}
                  <span className="font-bold text-ink tabular">{savedSettings?.safetyStockBufferPercent ?? settings.safetyStockBufferPercent}%</span>.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <p className="text-xs text-ink-3">
                {systemDirty
                  ? 'Ada perubahan yang belum disimpan.'
                  : `Tersimpan: peringatan ${savedSettings?.expiryWarningDays ?? settings.expiryWarningDays} hari · buffer ${savedSettings?.safetyStockBufferPercent ?? settings.safetyStockBufferPercent}%.`}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!systemDirty || savingSystem}
                  onClick={() => {
                    if (!savedSettings) return;
                    setSystem({
                      expiryWarningDays: String(savedSettings.expiryWarningDays),
                      safetyStockBufferPercent: String(savedSettings.safetyStockBufferPercent),
                    });
                    setSystemErrors({});
                    setSystemFormError(null);
                  }}
                >
                  Batalkan Perubahan
                </Button>
                <Button type="submit" loading={savingSystem} disabled={!systemDirty}>
                  {!savingSystem ? <Save className="h-4 w-4" aria-hidden="true" /> : null}
                  Simpan Pengaturan
                </Button>
              </div>
            </div>
          </form>
        </Card>
      ) : (
        <InfoNote tone="neutral" icon={<ShieldCheck className="h-4 w-4" />}>
          <span className="font-semibold text-ink">Pengaturan sistem hanya dapat diubah Admin Sistem.</span> Parameter seperti batas peringatan
          kedaluwarsa dan buffer stok pengaman prediksi saat ini:{' '}
          <span className="font-semibold text-ink">
            peringatan {savedSettings ? `${savedSettings.expiryWarningDays} hari` : '—'} · buffer {savedSettings ? `${savedSettings.safetyStockBufferPercent}%` : '—'}
          </span>
          . Hubungi Admin Sistem bila perlu menyesuaikannya.
        </InfoNote>
      )}

      {/* Matriks hak akses */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary" aria-hidden="true">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold tracking-[-0.01em] text-ink">Matriks Hak Akses Peran</h2>
              <p className="mt-0.5 text-sm text-ink-2">
                Ringkasan tindakan yang diizinkan untuk setiap peran. Peran Anda saat ini: <span className="font-semibold text-ink">{roleMeta.label}</span>.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4 text-xs font-medium text-ink-2">
            <span className="inline-flex items-center gap-1.5">
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-success-soft text-success" aria-hidden="true">
                <Check className="h-3.5 w-3.5" />
              </span>
              Diizinkan
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-inset text-ink-3" aria-hidden="true">
                <Minus className="h-3.5 w-3.5" />
              </span>
              Tidak diizinkan
            </span>
          </div>
        </div>

        <p className="mt-4 px-5 text-2xs text-ink-3 sm:hidden">Geser tabel ke samping untuk melihat semua peran.</p>
        <div className="mt-3 overflow-x-auto border-t border-line">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <caption className="sr-only">Matriks hak akses tiap peran di aplikasi Stoqo</caption>
            <thead>
              <tr className="bg-inset/70 text-2xs uppercase tracking-[0.08em] text-ink-3">
                <th scope="col" className="px-5 py-3 font-semibold">
                  Hak akses
                </th>
                {ALL_ROLES.map((item) => {
                  const isCurrent = item === role;
                  return (
                    <th
                      key={item}
                      scope="col"
                      className={cn('px-3 py-3 text-center font-semibold', isCurrent ? 'bg-primary-50 text-primary-700' : '')}
                    >
                      {ROLE_META[item].label}
                      {isCurrent ? <span className="mt-0.5 block text-2xs font-bold normal-case tracking-normal">Peran Anda</span> : null}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {PERMISSION_ROWS.map((row) => (
                <tr key={row.permission} className="table-row-hover">
                  <th scope="row" className="px-5 py-3 text-sm font-medium text-ink-2">
                    {row.label}
                  </th>
                  {ALL_ROLES.map((item) => {
                    const allowed = can(item, row.permission);
                    const isCurrent = item === role;
                    return (
                      <td key={item} className={cn('px-3 py-3 text-center', isCurrent ? 'bg-primary-50/50' : '')}>
                        {allowed ? (
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-success-soft text-success" title="Diizinkan">
                            <Check className="h-4 w-4" aria-hidden="true" />
                            <span className="sr-only">Diizinkan</span>
                          </span>
                        ) : (
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-inset text-ink-3" title="Tidak diizinkan">
                            <Minus className="h-4 w-4" aria-hidden="true" />
                            <span className="sr-only">Tidak diizinkan</span>
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line bg-inset/50 px-5 py-3 text-2xs leading-relaxed text-ink-3">
          Admin Sistem memiliki seluruh hak akses operasional sebagai cadangan bila anggota tim lain berhalangan. Peran diambil dari database
          setiap kali halaman dimuat sehingga perubahan peran oleh Admin Sistem langsung berlaku.
        </p>
      </Card>

      {/* Tentang & sesi */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="mb-4">
                <BrandLockup variant="light" />
              </div>
              <h2 className="text-lg font-bold tracking-[-0.01em] text-ink">Stoqo — Smart Stock Management</h2>
              <p className="mt-0.5 text-sm font-semibold text-primary">Kelola Stok, Lebih Mudah!</p>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-2">
                Aplikasi internal pengelolaan persediaan untuk Carrefour: mencatat stok masuk, keluar, penjualan, dan penyesuaian; memantau
                kedaluwarsa; memprediksi kebutuhan 7 dan 30 hari dengan metode statistik; mengelola pesanan supplier dengan persetujuan berjenjang;
                serta menyusun laporan yang dapat diunduh dalam PDF dan Excel.
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-pill border border-line bg-inset px-2.5 py-1 text-2xs font-bold text-ink-2">
              <CarrefourMark className="h-3.5 w-3.5" />
              v1.0 · Prototipe internal
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 border-t border-line bg-inset/40 p-5 sm:grid-cols-3">
            <div className="rounded-panel border border-line bg-white px-3.5 py-3">
              <p className="text-xs font-bold text-ink">Data contoh (simulasi)</p>
              <p className="mt-1 text-2xs leading-relaxed text-ink-2">
                Seluruh barang, penjualan, transaksi, pesanan, dan notifikasi adalah data simulasi yang tersimpan di database PostgreSQL.
              </p>
            </div>
            <div className="rounded-panel border border-line bg-white px-3.5 py-3">
              <p className="text-xs font-bold text-ink">Prediksi statistik</p>
              <p className="mt-1 text-2xs leading-relaxed text-ink-2">
                Prediksi memakai perhitungan statistik deterministik dari riwayat penjualan, stok, dan waktu kirim supplier — bukan AI generatif.
              </p>
            </div>
            <div className="rounded-panel border border-line bg-white px-3.5 py-3">
              <p className="text-xs font-bold text-ink">Satu alur terhubung</p>
              <p className="mt-1 text-2xs leading-relaxed text-ink-2">
                Perubahan stok, pesanan, dan pengaturan langsung memengaruhi dashboard, prediksi, notifikasi, dan laporan.
              </p>
            </div>
          </div>
        </Card>

        <Card className="flex min-w-0 flex-col">
          <div className="flex items-start gap-3 px-5 pt-5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-inset text-ink-2" aria-hidden="true">
              <LogOut className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold tracking-[-0.01em] text-ink">Sesi &amp; Keamanan</h2>
              <p className="mt-0.5 text-sm text-ink-2">Akun yang sedang aktif pada peramban ini.</p>
            </div>
          </div>
          <div className="flex flex-1 flex-col gap-4 p-5">
            <div className="flex items-center gap-3 rounded-panel border border-line bg-inset/60 px-4 py-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sidebar text-sm font-bold text-white" aria-hidden="true">
                {getInitials(user.name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-bold text-ink">{user.name}</p>
                <p className="truncate text-xs text-ink-2">{user.email}</p>
              </div>
              <RoleBadge role={role} />
            </div>
            <p className="text-sm leading-relaxed text-ink-2">
              <span className="font-semibold text-ink">{roleMeta.label}.</span> {roleMeta.description}
            </p>
            <div className="mt-auto flex flex-col gap-2.5 border-t border-line pt-4">
              <LogoutButton className="h-11 w-full justify-center border border-danger-line bg-danger-soft px-4 text-danger-700 hover:bg-[#fbdde0]">
                Keluar dari akun
              </LogoutButton>
              <Link
                href="/dashboard"
                className="inline-flex h-10 w-full items-center justify-center rounded-control text-sm font-semibold text-ink-2 transition-colors hover:bg-inset hover:text-ink"
              >
                Kembali ke Dashboard
              </Link>
            </div>
          </div>
        </Card>
      </div>

      <InfoNote tone="neutral" icon={<Info className="h-4 w-4" />}>
        Stoqo adalah prototipe internal Carrefour untuk keperluan demonstrasi. Perubahan profil, kata sandi, dan pengaturan sistem disimpan di
        database dan langsung berlaku; kata sandi disimpan sebagai hash bcrypt dan tidak pernah ditampilkan kembali.
      </InfoNote>
    </div>
  );
}
