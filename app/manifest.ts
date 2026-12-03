import type { MetadataRoute } from 'next';
export const dynamic = 'force-static';
const base = process.env.NEXT_PUBLIC_BASE_PATH || '';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Мы',
    short_name: 'Мы',
    description: 'Наше пространство',
    start_url: `${base}/`,
    scope: `${base}/`,
    display: 'standalone',
    background_color: '#1A1128',
    theme_color: '#1A1128',
    icons: [
      {
        src: `${base}/icon.png`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
    ],
  };
}