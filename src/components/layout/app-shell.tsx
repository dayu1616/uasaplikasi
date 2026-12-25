'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import {
  Bell,
  Boxes,
  LayoutDashboard,
  Menu,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Store,
  Target,
  TrendingUp,
  Truck,
  Users,
  X,
  BarChart3,
  type LucideIcon,
} from 'lucide-react';
import { can, ROLE_META, type Permission, type Role } from '@/lib/roles';
import { cn, getInitials } from '@/lib/utils';
import type { SessionUserDTO } from '@/types/stoqo';
import { BrandLockup, StoqoLogo, CarrefourMark } from '@/components/brand';
import { LogoutButton } from '@/components/layout/logout-button';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  permission?: Permission;
  match?: string[];
}

const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/barang', label: 'Data Barang', icon: Boxes, permission: 'products.view' },
  { href: '/prediksi', label: 'Prediksi Stok', icon: TrendingUp, permission: 'forecast.view' },
  { href: '/pemesanan', label: 'Pemesanan', icon: ShoppingCart, permission: 'orders.view' },
  { href: '/pemasok', label: 'Pemasok', icon: Truck, permission: 'suppliers.view' },
  { href: '/gerai', label: 'Stok per Gerai', icon: Store, permission: 'stores.view' },
  { href: '/dampak', label: 'Dampak Bisnis', icon: Target, permission: 'impact.view' },
  { href: '/laporan', label: 'Laporan', icon: BarChart3, permission: 'reports.view' },
  { href: '/notifikasi', label: 'Notifikasi', icon: Bell, permission: 'notifications.view' },
  { href: '/pengguna', label: 'Pengguna', icon: Users, permission: 'users.manage' },
  { href: '/pengaturan', label: 'Pengaturan', icon: Settings },
];

function titleForPath(pathname: string): string {
  const found = [...NAV_ITEMS].sort((a, b) => b.href.length - a.href.length).find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
  if (found) return found.label;
  if (pathname.startsWith('/akses-ditolak')) return 'Akses Ditolak';
  return 'Stoqo';
}

function SidebarContent({
  user,
  unread,
  pathname,
  onNavigate,
}: {
  user: SessionUserDTO;
  unread: number;
  pathname: string;
  onNavigate?: () => void;
}) {
  const role = user.role as Role;
  const meta = ROLE_META[role];
  const items = NAV_ITEMS.filter((item) => !item.permission || can(role, item.permission));

  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-gradient-to-b from-sidebar-700 via-sidebar to-sidebar-950 text-white">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(circle_at_top_right,rgba(157,146,255,0.38),transparent_62%)]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-28 -left-20 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(225,37,27,0.22),transparent_65%)]"
        aria-hidden="true"
      />
      <div className="relative px-5 pb-5 pt-6">
        <BrandLockup variant="dark" />
      </div>

      <div className="relative mx-5 mb-4 rounded-panel border border-white/10 bg-white/[0.07] px-3.5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
        <p className="flex items-center gap-2 text-2xs font-semibold uppercase tracking-[0.14em] text-white/45">
          <span className={cn('h-1.5 w-1.5 rounded-full', meta.accentDot)} aria-hidden="true" />
          Masuk sebagai
        </p>
        <p className="mt-1 truncate text-md font-bold text-white">{meta.label}</p>
        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-white/55">{meta.homeHint}</p>
      </div>

      <nav className="relative min-h-0 flex-1 overflow-y-auto px-3 pb-2" aria-label="Navigasi utama">
        <p className="px-3 pb-2 pt-1 text-2xs font-semibold uppercase tracking-[0.14em] text-white/40">Menu utama</p>
        <ul className="flex flex-col gap-1">
          {items.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'group relative flex items-center gap-3 rounded-control px-3 py-2.5 text-base font-semibold transition-all duration-150',
                    active
                      ? 'bg-gradient-to-r from-white/[0.19] to-white/[0.05] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.09)]'
                      : 'text-white/68 hover:translate-x-0.5 hover:bg-white/[0.07] hover:text-white'
                  )}
                >
                  {active ? (
                    <span
                      className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-gradient-to-b from-[#c3bcff] to-[#8f82ff] shadow-[0_0_12px_rgba(157,146,255,0.8)]"
                      aria-hidden="true"
                    />
                  ) : null}
                  <Icon className={cn('h-[18px] w-[18px] shrink-0 transition-colors', active ? 'text-[#d4cfff]' : 'text-white/50 group-hover:text-white/85')} aria-hidden="true" />
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.href === '/notifikasi' && unread > 0 ? (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-pill bg-carrefour-red px-1.5 text-2xs font-bold text-white shadow-[0_0_0_2px_rgba(255,255,255,0.08)] tabular">
                      {unread > 99 ? '99+' : unread}
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="relative border-t border-white/10 p-4">
        <div className="flex items-center gap-3">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-white/25 to-white/10 text-sm font-bold text-white ring-1 ring-white/20"
            aria-hidden="true"
          >
            {getInitials(user.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-bold text-white">{user.name}</p>
            <p className="truncate text-xs text-white/55">{meta.label}</p>
          </div>
          <LogoutButton iconOnly className="h-9 w-9 text-white/60 hover:bg-white/10 hover:text-white" label="Keluar dari akun" />
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-2xs leading-relaxed text-white/40">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Prototipe internal Carrefour · data contoh
        </p>
      </div>
    </div>
  );
}

export function AppShell({
  user,
  unread: initialUnread,
  children,
}: {
  user: SessionUserDTO;
  unread: number;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [unread, setUnread] = useState(initialUnread);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setUnread(initialUnread);
  }, [initialUnread]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    function handleUnread(event: Event) {
      const detail = (event as CustomEvent<unknown>).detail;
      if (typeof detail === 'number' && Number.isFinite(detail)) setUnread(Math.max(0, detail));
    }
    window.addEventListener('stoqo:unread', handleUnread);
    return () => window.removeEventListener('stoqo:unread', handleUnread);
  }, []);

  const pageTitle = titleForPath(pathname);
  const role = user.role as Role;
  const meta = ROLE_META[role];

  return (
    <div className="relative min-h-dvh overflow-x-clip bg-canvas">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[380px] bg-[radial-gradient(900px_300px_at_80%_0%,rgba(87,69,217,0.10),transparent_72%),radial-gradient(700px_260px_at_18%_0%,rgba(37,99,235,0.06),transparent_70%)]"
        aria-hidden="true"
      />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[268px] lg:block">
        <SidebarContent user={user} unread={unread} pathname={pathname} />
      </aside>

      {/* Header khusus ponsel & tablet */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line bg-white/90 px-4 backdrop-blur-md lg:hidden">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-control text-ink-2 transition-colors hover:bg-inset hover:text-ink"
            aria-label="Buka menu navigasi"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <Link href="/dashboard" className="flex items-center gap-2" aria-label="Stoqo — ke Dashboard">
            <StoqoLogo variant="light" compact subtitle={false} />
          </Link>
          <span className="hidden items-center gap-1.5 rounded-pill border border-line bg-inset px-2 py-1 text-2xs font-semibold text-ink-2 sm:inline-flex">
            <CarrefourMark className="h-3.5 w-3.5" />
            Carrefour
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Link
            href="/notifikasi"
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-control text-ink-2 transition-colors hover:bg-inset hover:text-ink"
            aria-label={unread > 0 ? `Notifikasi, ${unread} belum dibaca` : 'Notifikasi'}
          >
            <Bell className="h-5 w-5" aria-hidden="true" />
            {unread > 0 ? (
              <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-pill bg-carrefour-red px-1 text-[10px] font-bold leading-none text-white tabular">
                {unread > 9 ? '9+' : unread}
              </span>
            ) : null}
          </Link>
          <Link
            href="/pengaturan"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-50 text-sm font-bold text-primary-700"
            aria-label={`Pengaturan akun ${user.name}`}
          >
            {getInitials(user.name)}
          </Link>
        </div>
      </header>

      <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-[#14173a]/45 backdrop-blur-[2px] data-[state=open]:animate-fade-in lg:hidden" />
          <Dialog.Content className="fixed inset-y-0 left-0 z-50 w-[286px] max-w-[86vw] overflow-hidden shadow-overlay focus:outline-none data-[state=open]:animate-fade-in lg:hidden">
            <Dialog.Title className="sr-only">Menu navigasi Stoqo</Dialog.Title>
            <Dialog.Description className="sr-only">Navigasi utama aplikasi sesuai peran Anda.</Dialog.Description>
            <Dialog.Close
              className="absolute right-3 top-5 z-10 inline-flex h-9 w-9 items-center justify-center rounded-control text-white/70 transition-colors hover:bg-white/10 hover:text-white"
              aria-label="Tutup menu navigasi"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </Dialog.Close>
            <SidebarContent user={user} unread={unread} pathname={pathname} onNavigate={() => setMobileOpen(false)} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <div className="relative lg:pl-[268px]">
        <div className="mx-auto w-full max-w-[1440px] px-4 pb-14 pt-5 sm:px-6 lg:px-8 lg:pt-6">
          <div className="mb-5 hidden items-center justify-between gap-4 lg:flex">
            <p className="text-sm font-semibold text-ink-3">
              Stoqo <span className="mx-1.5 text-line-strong">/</span>
              <span className="text-ink-2">{pageTitle}</span>
            </p>
            <div className="flex items-center gap-2.5">
              <Link
                href="/notifikasi"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-white text-ink-2 shadow-card transition-all duration-150 hover:-translate-y-0.5 hover:border-primary-100 hover:text-primary-700"
                aria-label={unread > 0 ? `Notifikasi, ${unread} belum dibaca` : 'Notifikasi'}
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unread > 0 ? (
                  <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-pill bg-carrefour-red px-1 text-[10px] font-bold leading-none text-white tabular">
                    {unread > 99 ? '99+' : unread}
                  </span>
                ) : null}
              </Link>
              <span className="inline-flex items-center gap-1.5 rounded-pill border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink-2 shadow-card">
                <span className={cn('h-1.5 w-1.5 rounded-full', meta.accentDot)} aria-hidden="true" />
                Peran Anda: <span className="text-ink">{meta.label}</span>
              </span>
            </div>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
