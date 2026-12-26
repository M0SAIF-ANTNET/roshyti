# روشيتي (Roshyti) frontend

Arabic-first (RTL) Next.js App Router frontend for the روشيتي (Roshyti) prescription
fulfillment platform, wired to the NestJS API in `../backend`. No mock data: every
screen reads the real API and shows loading, error and empty states instead of
placeholders.

## Stack

Next.js 15 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS ·
shadcn/ui-style components on Radix primitives · React Hook Form + Zod ·
TanStack Query · Leaflet + OpenStreetMap · Sonner toasts.

## Run

```bash
npm install
cp .env.example .env.local          # NEXT_PUBLIC_API_URL=http://localhost:4000
npm run dev                          # http://localhost:3000
```

The API must be running (`docker compose up` in the repository root, then seed).
Demo accounts after seeding, password `Roshyti@1234`:
`patient@roshyti.demo`, `pharmacy@roshyti.demo`, `admin@roshyti.demo`.

```bash
npm run build     # production build (type-checked)
npm run start     # serve the build
npm run lint      # ESLint (flat config)
npm run test      # Vitest + React Testing Library
```

## Docker

`Dockerfile` matches the `frontend` service already declared in
`docker-compose.yml` (build `./frontend`, port 3000). It builds Next's
standalone output on `node:22-alpine` and runs as a non-root user.

`NEXT_PUBLIC_API_URL` is read **at request time** by the server layout and handed
to the browser through `window.__ROSHYTI_ENV__`, so the same image can be pointed at
a different API without a rebuild:

```yaml
frontend:
  environment:
    NEXT_PUBLIC_API_URL: http://localhost:4000
```

## How the API is used

* Base path `/api`; every request carries `Authorization: Bearer <accessToken>`.
* Auth returns `{ user, accessToken, refreshToken, accessTokenExpiresIn,
  refreshTokenExpiresAt }` **in the body**. There are no cookies, so the pair is
  kept in `localStorage` (`lib/auth/token-store.ts`).
* Refresh rotation is **single-use**: replaying an old refresh token revokes the
  whole token family. The client therefore rotates through one in-flight request
  per tab, re-reads the stored token just before rotating (another tab may have
  rotated it), and broadcasts the new session over `BroadcastChannel` so tabs
  converge instead of replaying. A failed rotation clears the session and sends
  the user to `/login?next=…`.
* A 401 triggers one rotation and one replay of the original request.
* Money is a decimal string (`"172.50"`). `lib/format/money.ts` converts to
  integer piastres with `BigInt`, adds/subtracts exactly, and formats with
  `Intl.NumberFormat` over a `BigInt` — no float arithmetic anywhere.
* Pagination follows `meta: { page, limit, total, totalPages, hasNextPage,
  hasPreviousPage }`; `Pagination` renders from that object.
* Errors use `{ statusCode, error, message, path, timestamp }`; `useErrorText`
  maps them to localized titles and keeps the server message as detail.

## Routes

| Area | Routes |
| --- | --- |
| Public | `/` (landing), `/medicines`, `/medicines/[id]`, `/login`, `/register`, `/register/pharmacy`, `/forgot-password`, `/forbidden`, 404 |
| Patient | `/dashboard`, `/prescriptions`, `/prescriptions/new`, `/prescriptions/[id]`, `/optimization/[requestId]`, `/checkout/[planId]`, `/orders`, `/orders/[id]`, `/addresses`, `/settings`, `/notifications` |
| Pharmacy | `/portal`, `/portal/orders`, `/portal/orders/[id]`, `/portal/inventory`, `/portal/profile` |
| Admin | `/admin`, `/admin/users`, `/admin/pharmacies`, `/admin/catalogue`, `/admin/orders`, `/admin/audit` |

Route groups `(customer)`, `(pharmacy)`, `(admin)` wrap their pages in
`RoleGuard`, which redirects anonymous visitors to `/login?next=…` and wrong-role
users to `/forbidden`. Because the API issues tokens in the body (no cookies), the
gate is client-side; the API remains the authority on every request.

## Structure

```
src/
  app/                 routes (public + three role groups)
  components/ui/       shadcn-style primitives (Radix + cva)
  components/common/   page header, empty/error states, money, status badge, pagination
  components/map/      Leaflet map (client-only, divIcon markers)
  components/plans/    plan card with cost breakdown and allocation
  lib/api/             typed client, error mapping, endpoint modules
  lib/auth/            token store (rotation-safe) and auth context
  lib/format/          money, phone, date helpers
  lib/i18n/            ar/en dictionaries + provider (RTL/LTR switching)
  lib/queries/         TanStack Query hooks and cache keys
  lib/validation/      Zod schemas shared with the forms
tests/                 Vitest + RTL suites
```

## Design

Deep medical green primary (`hsl(167 74% 20%)`), soft mint secondary, off-white
background, charcoal text, blue for informational states. All spacing uses
Tailwind's logical properties (`ps-`, `me-`, `start-`/`end-`) so RTL and LTR share
one stylesheet. Motion is limited to 160–220 ms fades; `prefers-reduced-motion`
disables it.

## Known limits (this build)

* No OCR: prescription items are typed manually; the uploaded file is stored for
  reference, exactly as the API documents.
* Payments use the backend's mock provider; no card data is collected.
* Password reset shows the development OTP only when the API runs with
  `DEV_EXPOSE_RESET_OTP=true`.
* The map is a thin Leaflet wrapper: OSM tiles, markers, click-to-pick. No
  geocoding, routing or clustering.
* `localStorage` is used for tokens because the API sets no cookies; an XSS in
  this app would expose the session. A cookie-based BFF would be the hardening
  step.

