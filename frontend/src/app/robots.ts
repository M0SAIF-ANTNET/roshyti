import type { MetadataRoute } from 'next';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://roshyti.com';

/**
 * The catalogue, the store pages and the marketing pages are public and should
 * be found. Everything behind a role is not: a crawler that lands on a portal URL
 * only ever sees a sign-in redirect.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/portal', '/admin', '/dashboard', '/doctor', '/delivery', '/settings', '/checkout', '/orders', '/basket'],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
