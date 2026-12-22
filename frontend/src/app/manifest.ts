import type { MetadataRoute } from 'next';

/**
 * PWA manifest. Arabic-first: روشيتي is the install name, Roshyti the Latin
 * fallback. Colours match the app palette (brand green on off-white paper).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'روشيتي | Roshyti',
    short_name: 'روشيتي',
    description:
      'منصة مصرية تقارن توافر الأدوية وأسعارها في الصيدليات المعتمدة وتبني خطة شراء كاملة من الروشتة.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    lang: 'ar',
    dir: 'rtl',
    background_color: '#f7f8f4',
    theme_color: '#0b5344',
    categories: ['health', 'medical', 'shopping'],
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
