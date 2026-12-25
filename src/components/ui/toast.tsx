'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ToastTone = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}

interface ToastFn {
  (message: string, tone?: ToastTone): void;
  success: (message: string) => void;
  error: (message: string) => void;
  warning: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = createContext<ToastFn | null>(null);

const TONE_STYLES: Record<ToastTone, { wrap: string; icon: string; Icon: typeof Info }> = {
  success: {
    wrap: 'border-success-line bg-white text-ink',
    icon: 'text-success',
    Icon: CheckCircle2,
  },
  error: {
    wrap: 'border-danger-line bg-white text-ink',
    icon: 'text-danger',
    Icon: XCircle,
  },
  warning: {
    wrap: 'border-warning-line bg-white text-ink',
    icon: 'text-warning',
    Icon: AlertTriangle,
  },
  info: {
    wrap: 'border-accent-100 bg-white text-ink',
    icon: 'text-accent',
    Icon: Info,
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const idRef = useRef(0);
  const timers = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const push = useCallback(
    (message: string, tone: ToastTone = 'info') => {
      idRef.current += 1;
      const id = idRef.current;
      setItems((current) => [...current.slice(-3), { id, tone, message }]);
      const timer = setTimeout(() => dismiss(id), tone === 'error' ? 6500 : 4500);
      timers.current.set(id, timer);
    },
    [dismiss]
  );

  useEffect(() => {
    const map = timers.current;
    return () => {
      map.forEach((timer) => clearTimeout(timer));
      map.clear();
    };
  }, []);

  const toast = useMemo<ToastFn>(() => {
    const fn = ((message: string, tone?: ToastTone) => push(message, tone ?? 'info')) as ToastFn;
    fn.success = (message: string) => push(message, 'success');
    fn.error = (message: string) => push(message, 'error');
    fn.warning = (message: string) => push(message, 'warning');
    fn.info = (message: string) => push(message, 'info');
    return fn;
  }, [push]);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[120] flex flex-col items-center gap-2 px-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:inset-x-auto sm:right-5 sm:items-end sm:px-0"
        aria-live="polite"
        aria-atomic="false"
      >
        {items.map((item) => {
          const style = TONE_STYLES[item.tone];
          const Icon = style.Icon;
          return (
            <div
              key={item.id}
              role={item.tone === 'error' ? 'alert' : 'status'}
              className={cn(
                'pointer-events-auto flex w-full max-w-md animate-toast-in items-start gap-3 rounded-panel border px-4 py-3 shadow-popover sm:w-auto sm:min-w-[320px] sm:max-w-sm',
                style.wrap
              )}
            >
              <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', style.icon)} aria-hidden="true" />
              <p className="min-w-0 flex-1 text-base font-medium leading-snug text-ink">{item.message}</p>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="-mr-1 -mt-0.5 rounded-lg p-1 text-ink-3 transition-colors hover:bg-inset hover:text-ink"
                aria-label="Tutup notifikasi"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastFn {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast harus dipakai di dalam ToastProvider.');
  }
  return context;
}
