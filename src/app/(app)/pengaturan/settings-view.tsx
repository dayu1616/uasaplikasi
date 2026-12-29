'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Info,
  KeyRound,
  LogOut,
  Save,
  Settings2,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { ApiClientError, apiFetch, getErrorMessage, zodFieldErrors } from '@/lib/client';
import { ROLE_META, can, type Role } from '@/lib/roles';
import { formatDateOnly, getInitials } from '@/lib/utils';
import { changePasswordSchema, profileUpdateSchema } from '@/lib/validations';
import type { AppSettingsDTO, SessionUserDTO } from '@/types/stoqo';
import { PageHeader, InfoNote } from '@/components/ui/misc';
import { Card } from '@/components/ui/card';
import { RoleBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, FormError } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { LogoutButton } from '@/components/layout/logout-button';
import type { SettingsImpactProductInput } from '@/lib/settings-impact';
import { SystemSettingsCard } from './system-settings-card';

function clearKey(errors: Record<string, string>, key: string): Record<string, string> {
  if (!errors[key]) return errors;
  const next = { ...errors };
  delete next[key];
  return next;
}

export function SettingsView({
  user,
  settings,
  impactProducts = [],
  historyProductCount = 0,
}: {
  user: SessionUserDTO;
  settings: AppSettingsDTO | null;
  impactProducts?: SettingsImpactProductInput[];
  historyProductCount?: number;
}) {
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
        description="Kelola profil dan kata sandi akun Anda, serta atur parameter sistem bila Anda Admin Sistem."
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
        <SystemSettingsCard
          settings={settings}
          products={impactProducts}
          historyProductCount={historyProductCount}
        />
      ) : !canManageSystem && settings ? (
        <InfoNote tone="neutral" icon={<ShieldCheck className="h-4 w-4" />}>
          <span className="font-semibold text-ink">Pengaturan sistem hanya dapat diubah Admin Sistem.</span> Nilai tersimpan saat ini:{' '}
          <span className="font-semibold text-ink">
            peringatan kedaluwarsa {settings.expiryWarningDays} hari · buffer stok pengaman {settings.safetyStockBufferPercent}%
          </span>
          . Akun Manajer Toko, Admin Gudang, dan Tim Pengadaan hanya dapat melihat nilai ini. Hubungi Admin Sistem bila perlu
          menyesuaikannya.
        </InfoNote>
      ) : null}

      {/* Tentang & sesi */}
      <div>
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
