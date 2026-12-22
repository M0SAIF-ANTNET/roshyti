import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from '@/components/providers';
import { plexArabic } from '@/lib/fonts';

// Canonical/OpenGraph base. On Vercel the deployment URL is the honest default
// until a custom domain is attached and set as NEXT_PUBLIC_SITE_URL.
const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'https://roshyti.com');
const DESCRIPTION =
  'منصة مصرية تقارن توافر الأدوية وأسعارها في الصيدليات المعتمدة وتبني خطة شراء كاملة من الروشتة.';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'روشيتي | Roshyti', template: '%s | روشيتي' },
  description: DESCRIPTION,
  applicationName: 'Roshyti',
  keywords: ['روشيتي', 'Roshyti', 'روشتة', 'صيدلية', 'أدوية', 'مصر', 'prescription', 'pharmacy', 'Egypt'],
  alternates: { canonical: '/' },
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/icon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    shortcut: ['/favicon.ico'],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  manifest: '/manifest.webmanifest',
  openGraph: {
    type: 'website',
    url: '/',
    siteName: 'روشيتي | Roshyti',
    title: 'روشيتي | Roshyti',
    description: DESCRIPTION,
    locale: 'ar_EG',
    alternateLocale: ['en_US'],
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'روشيتي - من الروشتة إلى خطة شراء كاملة',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'روشيتي | Roshyti',
    description: DESCRIPTION,
    images: ['/og-image.png'],
  },
  appleWebApp: { capable: true, title: 'روشيتي', statusBarStyle: 'default' },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: '#0e2a22',
  width: 'device-width',
  initialScale: 1,
};

/**
 * The API origin is injected at request time so the container environment
 * (`NEXT_PUBLIC_API_URL`) wins over whatever was baked in at build time.
 *
 * Nothing is injected when the variable is unset, which is the Vercel case: the
 * client then resolves the API on its own origin under /api (see lib/api/base.ts).
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '';
  return (
    <html lang="ar" dir="rtl" className={plexArabic.variable} suppressHydrationWarning>
      <head>
        {apiUrl ? (
          <script
            dangerouslySetInnerHTML={{
              __html: `window.__ROSHYTI_ENV__=${JSON.stringify({ apiUrl }).replace(/</g, '\\u003c')};`,
            }}
          />
        ) : null}
      </head>
      <body className="min-h-dvh bg-background text-foreground">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
