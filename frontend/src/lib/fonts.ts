import localFont from 'next/font/local';

/**
 * IBM Plex Sans Arabic, vendored into /public/fonts and self-hosted.
 *
 * Two reasons it is not fetched from Google at build time: the production image
 * must build without network access, and an Arabic-first product cannot flash a
 * fallback face. Arabic and Latin subsets are declared separately so the browser
 * only downloads the script it needs.
 */
export const plexArabic = localFont({
  src: [
    { path: '../../public/fonts/plex-ar-400-arabic.woff2', weight: '400', style: 'normal' },
    { path: '../../public/fonts/plex-ar-400-latin.woff2', weight: '400', style: 'normal' },
    { path: '../../public/fonts/plex-ar-500-arabic.woff2', weight: '500', style: 'normal' },
    { path: '../../public/fonts/plex-ar-500-latin.woff2', weight: '500', style: 'normal' },
    { path: '../../public/fonts/plex-ar-600-arabic.woff2', weight: '600', style: 'normal' },
    { path: '../../public/fonts/plex-ar-600-latin.woff2', weight: '600', style: 'normal' },
    { path: '../../public/fonts/plex-ar-700-arabic.woff2', weight: '700', style: 'normal' },
    { path: '../../public/fonts/plex-ar-700-latin.woff2', weight: '700', style: 'normal' },
  ],
  display: 'swap',
  variable: '--font-plex-ar',
  fallback: ['system-ui', 'Segoe UI', 'Noto Kufi Arabic', 'Tahoma', 'sans-serif'],
  preload: true,
});
