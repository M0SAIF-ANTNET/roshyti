import { StoreClient } from './store-client';

/**
 * The storefront shell is identical for every visitor: the pharmacy and its
 * stock arrive from the API in the browser. With a writable `.next/cache` in the
 * image, this page is rendered once and then served from the CDN for a minute,
 * so a shared store link does not provision a function per visit.
 */
export const revalidate = 60;

export default function Page() {
  return <StoreClient />;
}
