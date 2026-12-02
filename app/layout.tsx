import type { Metadata } from 'next';
import { Manrope, Caveat } from 'next/font/google';
import './globals.css';

const ui = Manrope({ subsets: ['latin', 'cyrillic'], variable: '--f-ui' });
const hand = Caveat({ subsets: ['latin', 'cyrillic'], variable: '--f-hand' });

export const metadata: Metadata = { title: 'Мы', description: 'Наше место' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body className={`${ui.variable} ${hand.variable} font-sans min-h-screen`}>{children}</body>
    </html>
  );
}