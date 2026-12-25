import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, verifySessionToken } from '@/lib/session';

/**
 * Melindungi halaman aplikasi: pengguna yang belum memiliki sesi valid diarahkan
 * ke halaman masuk. Pemeriksaan peran tetap dilakukan di server pada tiap halaman & API.
 */
export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await verifySessionToken(token) : null;

  if (!session) {
    const loginUrl = new URL('/login', request.url);
    const next = `${pathname}${search}`;
    if (next && next !== '/dashboard') loginUrl.searchParams.set('next', next);
    const response = NextResponse.redirect(loginUrl);
    if (token) response.cookies.delete(SESSION_COOKIE);
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/barang/:path*',
    '/prediksi/:path*',
    '/notifikasi/:path*',
    '/pemesanan/:path*',
    '/pemasok/:path*',
    '/gerai/:path*',
    '/dampak/:path*',
    '/laporan/:path*',
    '/pengguna/:path*',
    '/pengaturan/:path*',
    '/akses-ditolak/:path*',
  ],
};
