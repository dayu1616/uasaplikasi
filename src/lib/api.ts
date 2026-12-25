import 'server-only';
import { NextResponse } from 'next/server';
import { getCurrentUser, type SessionUser } from '@/lib/auth';
import { AppError } from '@/lib/errors';
import type { Role } from '@/lib/roles';

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ data }, { status });
}

export function fail(error: string, status = 400, fields?: Record<string, string>) {
  return NextResponse.json(fields ? { error, fields } : { error }, { status });
}

export type ApiAuthResult = { user: SessionUser; error?: never } | { user?: never; error: NextResponse };

/** Wajib login; bila `allowed` diisi, peran di luar daftar mendapat 403. */
export async function requireApiUser(allowed?: Role[]): Promise<ApiAuthResult> {
  const user = await getCurrentUser();
  if (!user) {
    return { error: fail('Sesi Anda sudah berakhir. Silakan masuk kembali.', 401) };
  }
  if (allowed && !allowed.includes(user.role)) {
    return { error: fail('Anda tidak memiliki hak akses untuk tindakan ini.', 403) };
  }
  return { user };
}

/** Mengubah error tak terduga menjadi respons JSON yang aman untuk pengguna. */
export function serverError(context: string, error: unknown) {
  console.error(`[stoqo:${context}]`, error);
  return fail('Terjadi kendala pada server. Silakan coba beberapa saat lagi.', 500);
}

/** Memetakan AppError terkontrol ke respons; error lain dicatat dan disamarkan. */
export function handleRouteError(context: string, error: unknown) {
  if (error instanceof AppError) return fail(error.message, error.status, error.fields);
  return serverError(context, error);
}
