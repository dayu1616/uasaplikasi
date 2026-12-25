import type { ZodError } from 'zod';

/** Error dari API dengan status HTTP, pesan, dan error per-field (opsional). */
export class ApiClientError extends Error {
  status: number;
  fields?: Record<string, string>;

  constructor(message: string, status: number, fields?: Record<string, string>) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.fields = fields;
  }
}

interface ApiErrorPayload {
  error?: string;
  fields?: Record<string, string>;
}

/**
 * Fetch wrapper untuk komponen klien.
 * - Membaca `{ data }` dari response sukses.
 * - Melempar `ApiClientError` dengan pesan & field error dari server.
 * - Mengarahkan ke halaman login bila sesi berakhir (401).
 */
export async function apiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');

  let response: Response;
  try {
    response = await fetch(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...init,
      headers,
    });
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error;
    throw new ApiClientError('Tidak dapat terhubung ke server. Periksa koneksi Anda lalu coba lagi.', 0);
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const errorPayload = payload as ApiErrorPayload | null;
    if (
      response.status === 401 &&
      typeof window !== 'undefined' &&
      !url.startsWith('/api/auth/') &&
      !url.startsWith('/api/profile')
    ) {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.assign(`/login?next=${next}`);
    }
    throw new ApiClientError(
      errorPayload?.error ?? 'Terjadi kesalahan pada server. Silakan coba beberapa saat lagi.',
      response.status,
      errorPayload?.fields
    );
  }

  return (payload as { data: T }).data;
}

/** Mengubah ZodError menjadi peta error per-field (issue pertama tiap field). */
export function zodFieldErrors(error: ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_form';
    if (!fields[key]) fields[key] = issue.message;
  }
  return fields;
}

export function getErrorMessage(error: unknown, fallback = 'Terjadi kesalahan. Silakan coba lagi.'): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}
