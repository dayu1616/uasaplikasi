'use client';

import { useEffect } from 'react';

/**
 * Fallback terakhir bila Root Layout ikut gagal dirender.
 * Sengaja memakai inline style agar tetap tampil walau stylesheet aplikasi tidak termuat.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Stoqo — kesalahan global:', error);
  }, [error]);

  return (
    <html lang="id">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#F5F6FB',
          color: '#1B1F3B',
          fontFamily: 'system-ui, "Segoe UI", sans-serif',
          padding: '24px',
        }}
      >
        <main
          role="alert"
          style={{
            maxWidth: '460px',
            width: '100%',
            background: '#FFFFFF',
            border: '1px solid #E3E6F0',
            borderRadius: '20px',
            padding: '32px',
            textAlign: 'center',
            boxShadow: '0 18px 40px -24px rgba(27, 31, 59, 0.28)',
          }}
        >
          <p style={{ margin: 0, fontWeight: 800, fontSize: '20px', letterSpacing: '-0.02em' }}>Stoqo</p>
          <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#6B7390', fontWeight: 600 }}>
            Smart Stock Management — Carrefour
          </p>
          <h1 style={{ margin: '20px 0 0', fontSize: '22px', lineHeight: 1.25 }}>Aplikasi gagal dimuat</h1>
          <p style={{ margin: '10px 0 0', fontSize: '15px', lineHeight: 1.6, color: '#454C6B' }}>
            Terjadi kesalahan tak terduga saat memuat Stoqo. Muat ulang halaman untuk mencoba kembali.
          </p>
          {error.digest ? (
            <p style={{ margin: '12px 0 0', fontSize: '12px', color: '#6B7390' }}>Kode kesalahan: {error.digest}</p>
          ) : null}
          <button
            type="button"
            onClick={() => reset()}
            style={{
              marginTop: '22px',
              height: '44px',
              padding: '0 20px',
              border: 'none',
              borderRadius: '12px',
              background: '#5745D9',
              color: '#FFFFFF',
              fontSize: '15px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Coba Lagi
          </button>
        </main>
      </body>
    </html>
  );
}
