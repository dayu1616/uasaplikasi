'use client';

import { useState, type ReactNode } from 'react';
import { LogOut } from 'lucide-react';
import { apiFetch } from '@/lib/client';
import { cn } from '@/lib/utils';

export function LogoutButton({
  className,
  children,
  iconOnly = false,
  label = 'Keluar',
}: {
  className?: string;
  children?: ReactNode;
  iconOnly?: boolean;
  label?: string;
}) {
  const [loading, setLoading] = useState(false);

  async function handleLogout() {
    if (loading) return;
    setLoading(true);
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Tetap arahkan ke halaman masuk meskipun server tidak dapat dihubungi.
    } finally {
      window.location.assign('/login');
    }
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={loading}
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : undefined}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-control text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-60',
        className
      )}
    >
      <LogOut className={cn('h-4 w-4', loading && 'animate-pulse')} aria-hidden="true" />
      {iconOnly ? null : <span>{children ?? (loading ? 'Keluar…' : label)}</span>}
    </button>
  );
}
