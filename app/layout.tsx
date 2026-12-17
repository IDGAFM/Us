import type { Metadata, Viewport } from 'next';
import { Manrope, Caveat } from 'next/font/google';
import './globals.css';
import { FeedbackHost } from './components/Feedback';

const ui = Manrope({ subsets: ['latin', 'cyrillic'], variable: '--f-ui' });
const hand = Caveat({ subsets: ['latin', 'cyrillic'], variable: '--f-hand' });
const base = process.env.NEXT_PUBLIC_BASE_PATH || '';
const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

export const metadata: Metadata = {
  title: 'Мы',
  description: 'Наше место',
  manifest: `${base}/manifest.webmanifest`,
  other: { 'mobile-web-app-capable': 'yes' },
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

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <head>
        {sbUrl && <link rel="preconnect" href={sbUrl} crossOrigin="anonymous" />}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var p=JSON.parse(localStorage.getItem('us_prefs_v1')||'{}');if(p&&p.accent)document.documentElement.setAttribute('data-accent',p.accent)}catch(e){}",
          }}
        />
      </head>
      <body className={`${ui.variable} ${hand.variable} font-sans min-h-dvh`}>
        {children}
        <FeedbackHost />
      </body>
    </html>
  );
}