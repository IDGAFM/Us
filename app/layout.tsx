import type { Metadata, Viewport } from 'next';
import './globals.css';

const base = process.env.NEXT_PUBLIC_BASE_PATH || '';

export const metadata: Metadata = {
  title: 'Мы',
  description: 'Наше пространство',
  manifest: `${base}/manifest.webmanifest`,
  icons: {
    icon: `${base}/icon.png`,
    apple: `${base}/apple-icon.png`,
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Мы',
  },
};

export const viewport: Viewport = {
  themeColor: '#1A1128',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}