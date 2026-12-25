'use client';

import { useCallback, useMemo, useState } from 'react';
import {
  Eye,
  EyeOff,
  Info,
  LockKeyhole,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { ApiClientError, apiFetch, getErrorMessage, zodFieldErrors } from '@/lib/client';
import { ALL_ROLES, ROLE_META, type Role } from '@/lib/roles';
import { cn, formatDateOnly, formatNumber, getInitials } from '@/lib/utils';
import { createUserSchema, updateUserSchema } from '@/lib/validations';
import type { UserDTO } from '@/types/stoqo';
import { PageHeader, EmptyState, InfoNote } from '@/components/ui/misc';
import { Card } from '@/components/ui/card';
import { RoleBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Modal } from '@/components/ui/modal';
import { Field, FormError } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';

type RoleFilter = 'ALL' | Role;
type FormModalState = { mode: 'create' } | { mode: 'edit'; user: UserDTO };

export function UsersView({ initialUsers, currentUserId }: { initialUsers: UserDTO[]; currentUserId: string }) {
  const toast = useToast();
  const [users, setUsers] = useState<UserDTO[]>(initialUsers);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');
  const [modal, setModal] = useState<FormModalState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserDTO | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await apiFetch<{ users: UserDTO[] }>('/api/users');
      setUsers(data.users);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setRefreshing(false);
    }
  }, [toast]);

  const roleCounts = useMemo(() => {
    const counts: Record<Role, number> = { ADMIN: 0, MANAGER: 0, WAREHOUSE: 0, PURCHASING: 0 };
    for (const user of users) counts[user.role] += 1;
    return counts;
  }, [users]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return users.filter((user) => {
      if (roleFilter !== 'ALL' && user.role !== roleFilter) return false;
      if (query && !`${user.name} ${user.username} ${user.email} ${user.roleLabel}`.toLowerCase().includes(query)) return false;
      return true;
    });
  }, [users, search, roleFilter]);

  const hasFilter = search.trim() !== '' || roleFilter !== 'ALL';

  function resetFilters() {
    setSearch('');
    setRoleFilter('ALL');
  }

  function openCreate() {
    setModal({ mode: 'create' });
  }

  function openEdit(user: UserDTO) {
    setModal({ mode: 'edit', user });
  }

  function openDelete(user: UserDTO) {
    setDeleteError(null);
    setDeleteTarget(user);
  }

  async function handleSaved(_user: UserDTO, message: string) {
    setModal(null);
    toast.success(message);
    await refresh();
  }

  async function handleDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const result = await apiFetch<{ message: string }>(`/api/users/${deleteTarget.id}`, { method: 'DELETE' });
      toast.success(result.message);
      setDeleteTarget(null);
      await refresh();
    } catch (error) {
      const message = getErrorMessage(error, 'Akun gagal dihapus. Silakan coba lagi.');
      setDeleteError(message);
      toast.error(message);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={
          <>
            <Users className="h-4 w-4" aria-hidden="true" />
            Manajemen akses &amp; peran
          </>
        }
        title="Pengguna"
        description="Kelola akun tim Carrefour yang dapat masuk ke Stoqo beserta perannya. Setiap peran melihat menu dan tindakan yang berbeda sesuai tanggung jawabnya."
        actions={
          <>
            <Button variant="secondary" onClick={() => void refresh()} loading={refreshing}>
              {!refreshing ? <RefreshCw className="h-4 w-4" aria-hidden="true" /> : null}
              Muat ulang
            </Button>
            <Button onClick={openCreate}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Tambah Pengguna
            </Button>
          </>
        }
      />

      {/* Ringkasan peran */}
      <section aria-label="Jumlah pengguna per peran" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {ALL_ROLES.map((role) => {
          const meta = ROLE_META[role];
          const active = roleFilter === role;
          return (
            <button
              key={role}
              type="button"
              onClick={() => setRoleFilter((current) => (current === role ? 'ALL' : role))}
              aria-pressed={active}
              title={`Tampilkan akun dengan peran ${meta.label}`}
              className={cn(
                'rounded-card border bg-surface p-5 text-left shadow-[0_1px_2px_rgba(20,23,58,0.04)] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
                active ? 'border-primary ring-2 ring-primary/20' : 'border-line hover:border-primary-100'
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-semibold text-ink-2">{meta.label}</p>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary" aria-hidden="true">
                  <Users className="h-5 w-5" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-extrabold tracking-[-0.02em] text-ink tabular">{formatNumber(roleCounts[role])}</p>
              <p className="mt-1 text-sm leading-relaxed text-ink-2">{meta.description}</p>
            </button>
          );
        })}
      </section>

      <Card className="overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-line px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-[300px]">
              <label htmlFor="user-search" className="sr-only">
                Cari pengguna
              </label>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
              <input
                id="user-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama, nama pengguna, atau email…"
                className="field-input pl-10"
              />
            </div>
            <div className="w-full sm:w-[200px]">
              <label htmlFor="user-role-filter" className="sr-only">
                Saring berdasarkan peran
              </label>
              <select
                id="user-role-filter"
                value={roleFilter}
                onChange={(event) => setRoleFilter(event.target.value as RoleFilter)}
                className="field-input"
              >
                <option value="ALL">Semua peran</option>
                {ALL_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_META[role].label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="text-sm text-ink-2">
            Menampilkan <span className="font-semibold text-ink tabular">{filtered.length}</span> dari{' '}
            <span className="font-semibold text-ink tabular">{users.length}</span> akun
            {roleFilter !== 'ALL' ? (
              <>
                {' '}
                · peran <span className="font-semibold text-ink">{ROLE_META[roleFilter].label}</span>
              </>
            ) : null}
          </p>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Search className="h-6 w-6" />}
            title={users.length === 0 ? 'Belum ada pengguna' : 'Tidak ada akun yang cocok'}
            description={
              users.length === 0
                ? 'Tambahkan akun pertama untuk tim Anda.'
                : 'Ubah kata kunci pencarian atau pilih peran lain untuk melihat akun yang tersedia.'
            }
            action={
              hasFilter ? (
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  Hapus filter
                </Button>
              ) : (
                <Button size="sm" onClick={openCreate}>
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  Tambah Pengguna
                </Button>
              )
            }
          />
        ) : (
          <>
            {/* Tabel desktop */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[820px] border-collapse text-left">
                <caption className="sr-only">Daftar akun pengguna Stoqo</caption>
                <thead>
                  <tr className="bg-inset/70 text-2xs uppercase tracking-[0.08em] text-ink-3">
                    <th scope="col" className="px-5 py-3 font-semibold">
                      Pengguna
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Peran
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Aktivitas
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Dibuat
                    </th>
                    <th scope="col" className="px-5 py-3 text-right font-semibold">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map((user) => {
                    const isSelf = user.id === currentUserId;
                    return (
                      <tr key={user.id} className="table-row-hover">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <span
                              className={cn(
                                'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold',
                                isSelf ? 'bg-primary text-white' : 'bg-primary-50 text-primary-700'
                              )}
                              aria-hidden="true"
                            >
                              {getInitials(user.name)}
                            </span>
                            <div className="min-w-0">
                              <p className="flex items-center gap-1.5 text-sm font-bold text-ink">
                                {user.name}
                                {isSelf ? (
                                  <span className="rounded-pill border border-primary-100 bg-primary-50 px-2 py-0.5 text-2xs font-bold text-primary-700">
                                    Anda
                                  </span>
                                ) : null}
                              </p>
                              <p className="mt-0.5 truncate text-xs text-ink-2">
                                <span className="font-medium text-ink-2">@{user.username}</span> · {user.email}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <RoleBadge role={user.role} />
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="text-sm font-semibold text-ink tabular">{formatNumber(user.transactionCount ?? 0)} transaksi</p>
                          <p className="text-2xs text-ink-3">pergerakan stok tercatat</p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-sm text-ink-2 tabular">{formatDateOnly(user.createdAt)}</td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="secondary"
                              size="icon-sm"
                              onClick={() => openEdit(user)}
                              aria-label={`Ubah akun ${user.name}`}
                              title="Ubah akun"
                            >
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                            </Button>
                            <Button
                              variant="danger-soft"
                              size="icon-sm"
                              onClick={() => openDelete(user)}
                              disabled={isSelf}
                              aria-label={isSelf ? 'Anda tidak dapat menghapus akun sendiri' : `Hapus akun ${user.name}`}
                              title={isSelf ? 'Anda tidak dapat menghapus akun yang sedang digunakan' : 'Hapus akun'}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Kartu ponsel & tablet kecil */}
            <ul className="divide-y divide-line md:hidden">
              {filtered.map((user) => {
                const isSelf = user.id === currentUserId;
                return (
                  <li key={user.id} className="flex flex-col gap-3 px-4 py-4">
                    <div className="flex items-start gap-3">
                      <span
                        className={cn(
                          'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold',
                          isSelf ? 'bg-primary text-white' : 'bg-primary-50 text-primary-700'
                        )}
                        aria-hidden="true"
                      >
                        {getInitials(user.name)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-base font-bold text-ink">{user.name}</p>
                          {isSelf ? (
                            <span className="rounded-pill border border-primary-100 bg-primary-50 px-2 py-0.5 text-2xs font-bold text-primary-700">
                              Anda
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 break-all text-xs text-ink-2">
                          @{user.username} · {user.email}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <RoleBadge role={user.role} />
                          <span className="text-2xs text-ink-3">
                            {formatNumber(user.transactionCount ?? 0)} transaksi stok · dibuat {formatDateOnly(user.createdAt)}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="secondary" size="sm" className="flex-1" onClick={() => openEdit(user)}>
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                        Ubah
                      </Button>
                      <Button
                        variant="danger-soft"
                        size="sm"
                        className="flex-1"
                        onClick={() => openDelete(user)}
                        disabled={isSelf}
                        title={isSelf ? 'Anda tidak dapat menghapus akun yang sedang digunakan' : undefined}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        Hapus
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Card>

      <InfoNote tone="neutral" icon={<Info className="h-4 w-4" />}>
        <span className="font-semibold text-ink">Aturan akun:</span> Admin Sistem tidak dapat menurunkan peran atau menghapus akunnya sendiri,
        dan sistem selalu menyimpan minimal satu Admin Sistem. Akun yang pernah membuat pesanan tidak dapat dihapus agar riwayat pesanan tetap
        utuh. Kata sandi disimpan dalam bentuk hash dan hanya dapat diubah, tidak dapat dilihat. Semua akun di sini adalah akun demo prototipe.
      </InfoNote>

      {modal ? (
        <UserFormModal
          key={modal.mode === 'edit' ? `edit-${modal.user.id}` : 'create'}
          mode={modal.mode}
          user={modal.mode === 'edit' ? modal.user : null}
          isSelf={modal.mode === 'edit' && modal.user.id === currentUserId}
          onClose={() => setModal(null)}
          onSaved={handleSaved}
        />
      ) : null}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
        title={deleteTarget ? `Hapus akun ${deleteTarget.name}?` : 'Hapus akun?'}
        description={
          deleteTarget ? (
            <>
              Akun <span className="font-semibold text-ink">@{deleteTarget.username}</span> ({deleteTarget.roleLabel}) akan dihapus permanen dan
              tidak dapat masuk lagi ke Stoqo. Riwayat transaksi stok yang pernah dicatat tetap tersimpan tanpa keterkaitan petugas.
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Hapus Akun"
        cancelLabel="Batal"
        tone="danger"
        loading={deleting}
        onConfirm={() => void handleDelete()}
      >
        <FormError message={deleteError} />
        {deleteTarget && (deleteTarget.transactionCount ?? 0) > 0 ? (
          <div className="mt-3 rounded-panel border border-warning-line bg-warning-soft/70 px-3.5 py-3 text-sm text-warning-700">
            Akun ini tercatat pada {formatNumber(deleteTarget.transactionCount ?? 0)} transaksi stok. Transaksi tersebut akan tetap ada dengan
            petugas kosong (Sistem).
          </div>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                            Formulir tambah/ubah                            */
/* -------------------------------------------------------------------------- */

function UserFormModal({
  mode,
  user,
  isSelf,
  onClose,
  onSaved,
}: {
  mode: 'create' | 'edit';
  user: UserDTO | null;
  isSelf: boolean;
  onClose: () => void;
  onSaved: (user: UserDTO, message: string) => Promise<void>;
}) {
  const [name, setName] = useState(user?.name ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [role, setRole] = useState<string>(user?.role ?? 'WAREHOUSE');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedRole = (ALL_ROLES as string[]).includes(role) ? (role as Role) : 'WAREHOUSE';
  const roleMeta = ROLE_META[selectedRole];

  function clearError(key: string) {
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  async function handleSubmit() {
    if (submitting) return;
    setFormError(null);
    const base = { name, username, email, role };
    const parsed =
      mode === 'create'
        ? createUserSchema.safeParse({ ...base, password })
        : updateUserSchema.safeParse({ ...base, password: password || undefined });

    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const result =
        mode === 'create'
          ? await apiFetch<{ user: UserDTO; message: string }>('/api/users', {
              method: 'POST',
              body: JSON.stringify(parsed.data),
            })
          : await apiFetch<{ user: UserDTO; message: string }>(`/api/users/${user?.id}`, {
              method: 'PATCH',
              body: JSON.stringify(parsed.data),
            });
      await onSaved(result.user, result.message);
    } catch (error) {
      const message = getErrorMessage(error);
      if (error instanceof ApiClientError && error.fields) setErrors(error.fields);
      setFormError(message);
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open && !submitting) onClose();
      }}
      title={mode === 'create' ? 'Tambah Pengguna' : 'Ubah Akun Pengguna'}
      description={
        mode === 'create'
          ? 'Buat akun baru untuk anggota tim. Mereka dapat langsung masuk memakai email atau nama pengguna dan kata sandi ini.'
          : `Perbarui data akun @${user?.username ?? ''}. Kosongkan kata sandi bila tidak ingin mengubahnya.`
      }
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Batal
          </Button>
          <Button onClick={() => void handleSubmit()} loading={submitting}>
            {mode === 'create' ? <UserPlus className="h-4 w-4" aria-hidden="true" /> : <ShieldCheck className="h-4 w-4" aria-hidden="true" />}
            {mode === 'create' ? 'Simpan Pengguna' : 'Simpan Perubahan'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormError message={formError} />

        <Field label="Nama lengkap" htmlFor="user-name" error={errors.name} required>
          <input
            id="user-name"
            type="text"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              clearError('name');
            }}
            autoComplete="off"
            maxLength={80}
            placeholder="Contoh: Dewi Lestari"
            aria-invalid={Boolean(errors.name)}
            className="field-input"
            disabled={submitting}
          />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            label="Nama pengguna"
            htmlFor="user-username"
            error={errors.username}
            required
            hint="3–24 karakter: huruf kecil, angka, titik, garis bawah, atau tanda hubung."
          >
            <input
              id="user-username"
              type="text"
              value={username}
              onChange={(event) => {
                setUsername(event.target.value.toLowerCase());
                clearError('username');
              }}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={24}
              placeholder="dewi.lestari"
              aria-invalid={Boolean(errors.username)}
              className="field-input"
              disabled={submitting}
            />
          </Field>

          <Field label="Email" htmlFor="user-email" error={errors.email} required>
            <input
              id="user-email"
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                clearError('email');
              }}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={120}
              placeholder="dewi@stoqo.id"
              aria-invalid={Boolean(errors.email)}
              className="field-input"
              disabled={submitting}
            />
          </Field>
        </div>

        <Field
          label="Peran"
          htmlFor="user-role"
          error={errors.role}
          required
          hint={isSelf ? 'Anda tidak dapat mengubah peran akun sendiri. Minta Admin Sistem lain bila perlu.' : undefined}
        >
          <select
            id="user-role"
            value={role}
            onChange={(event) => {
              setRole(event.target.value);
              clearError('role');
            }}
            aria-invalid={Boolean(errors.role)}
            className="field-input"
            disabled={submitting || isSelf}
          >
            {ALL_ROLES.map((item) => (
              <option key={item} value={item}>
                {ROLE_META[item].label}
              </option>
            ))}
          </select>
        </Field>

        <div className="flex items-start gap-2.5 rounded-panel border border-primary-100 bg-primary-50/80 px-3.5 py-3 text-sm leading-relaxed text-primary-700">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            <span className="font-semibold">{roleMeta.label}:</span> {roleMeta.description}
          </p>
        </div>

        <Field
          label={mode === 'create' ? 'Kata sandi' : 'Kata sandi baru (opsional)'}
          htmlFor="user-password"
          error={errors.password}
          required={mode === 'create'}
          hint={
            mode === 'create'
              ? 'Minimal 8 karakter serta memuat huruf dan angka. Sampaikan kata sandi ini kepada pemilik akun.'
              : 'Kosongkan bila tidak ingin mengubah kata sandi. Bila diisi: minimal 8 karakter serta memuat huruf dan angka.'
          }
        >
          <div className="relative">
            <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
            <input
              id="user-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                clearError('password');
              }}
              autoComplete="new-password"
              maxLength={72}
              placeholder={mode === 'create' ? 'Contoh: dewi12345' : 'Biarkan kosong bila tetap'}
              aria-invalid={Boolean(errors.password)}
              className="field-input pl-10 pr-11"
              disabled={submitting}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-inset hover:text-ink"
              aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              aria-pressed={showPassword}
              disabled={submitting}
            >
              {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        </Field>

        {isSelf ? (
          <InfoNote tone="info" icon={<Info className="h-4 w-4" />}>
            Anda sedang mengubah akun sendiri. Nama, nama pengguna, dan email baru langsung dipakai pada sesi berikutnya. Untuk mengganti kata
            sandi akun sendiri, gunakan halaman Pengaturan.
          </InfoNote>
        ) : null}
      </div>
    </Modal>
  );
}
