import { StoreClient } from './store-client';

/**
 * The storefront shell is the same for every visitor - the pharmacy and its
 * stock arrive from the API in the browser - so the CDN can hold the HTML for a
 * minute instead of provisioning a function for every shared store link.
 */
export const revalidate = 60;

export default function Page() {
  return <StoreClient />;
}
