import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { ToastProvider } from '@/components/ui/toast';

const jakarta = localFont({
  src: [
    {
      path: './fonts/plus-jakarta-sans-latin.woff2',
      weight: '400 800',
      style: 'normal',
    },
  ],
  variable: '--font-jakarta',
  display: 'swap',
  fallback: ['system-ui', 'Segoe UI', 'sans-serif'],
  preload: true,
});

export const metadata: Metadata = {
  title: {
    default: 'Stoqo — Smart Stock Management | Carrefour',
    template: '%s · Stoqo Carrefour',
  },
  description:
    'Stoqo adalah sistem internal pengelolaan persediaan barang untuk Carrefour: pantau stok, prediksi kebutuhan, kelola pemesanan, dan unduh laporan.',
  applicationName: 'Stoqo',
  keywords: ['Stoqo', 'Carrefour', 'manajemen stok', 'persediaan', 'prediksi stok', 'inventory'],
  authors: [{ name: 'Stoqo' }],
  formatDetection: { telephone: false, email: false, address: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#28236F',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className={jakarta.variable}>
      <body className="min-h-dvh bg-canvas font-sans text-ink antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
