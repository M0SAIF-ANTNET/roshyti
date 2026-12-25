# روشيتي · Roshyti

Prescription fulfillment optimization platform for Egypt. A patient enters a
prescription, the platform compares pharmacy inventories across Greater Cairo and
returns complete purchasing plans - lowest total cost, fastest fulfilment, fewest
pharmacies - then turns the chosen plan into an order that pharmacies confirm
item by item.

Arabic-first UI, full RTL, EGP, Egyptian phone numbers and addresses.
Five roles: patient, pharmacy, administrator, doctor, and delivery courier.

> **Every pharmacy, medicine, price, stock level and prescription in the demo
> dataset is simulated.** Rows are flagged `isSimulated: true` in the database
> and labelled in the API. Nothing in the seed is real availability.

## Stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js (App Router), React, TypeScript, Tailwind, shadcn/ui, TanStack Query, Leaflet/OpenStreetMap |
| Backend | NestJS 11, TypeScript, REST, Prisma 6, Swagger |
| Database | PostgreSQL 16 + PostGIS |
| Optimization | Python, FastAPI, Google OR-Tools (MILP) |
| Infra | Docker Compose, Redis, environment-based configuration |

## Repository layout

```
roshyti/
  backend/                NestJS API, Prisma schema, migrations, seed, tests
    prisma/schema.prisma  29 models, 19 enums
    prisma/migrations/    initial schema + PostGIS geography columns
    src/modules/          auth, customers, medicines, pharmacies, inventory,
                          prescriptions, optimization, orders, pharmacy-portal,
                          admin, notifications, platform
    test/                 end-to-end suite (real database + solver)
  frontend/               Next.js app (owned separately in this build)
  optimization-service/   FastAPI + OR-Tools solver (owned separately in this build)
  infrastructure/         database init scripts
  docs/                   architecture, API, optimization, setup, limitations
  docker-compose.yml
  .env.example
```

## Quick start

```bash
cp .env.example .env
docker compose up -d --build
docker compose run --rm backend node dist-seed/prisma/seed.js
```

* Frontend http://localhost:3000
* API http://localhost:4000/api
* Swagger http://localhost:4000/api/docs
* Solver http://localhost:8000/docs

Demo accounts (password `Roshyti@1234` for all):

| Role | Email |
| --- | --- |
| Patient | `patient@roshyti.demo` |
| Patient | `patient2@roshyti.demo` |
| Pharmacy | `pharmacy@roshyti.demo` ... `pharmacy10@roshyti.demo` |
| Admin | `admin@roshyti.demo` |
| Doctor | `doctor@roshyti.demo` |
| Delivery | `delivery@roshyti.demo` |

Sign in at `/login` with the email and `Roshyti@1234`; each role lands on its own
home (`/dashboard`, `/portal`, `/admin`, `/doctor`, `/delivery`). The delivery
account is a courier: it sees the delivery legs assigned to it plus the unclaimed
legs of orders already out for delivery, and marking the last leg delivered
completes the order.

Full instructions, host-only setup and troubleshooting: [`docs/local-setup.md`](docs/local-setup.md).

## What is implemented (backend)

* **Auth** - register (patient / pharmacy), login by email or Egyptian mobile,
  JWT access tokens, opaque rotating refresh tokens with family revocation on
  replay, logout, password reset with a clearly separated dev OTP mode, account
  lockout, role-based access control.
* **Customers** - profile, saved addresses with coordinates, default address
  handling.
* **Catalogue** - 50-entry medicine catalogue, search by brand, generic name,
  ingredient, manufacturer or barcode, per-pharmacy availability that only shows
  stock-backed offers.
* **Pharmacies** - public directory with distance filter and open-now state,
  self-service profile, delivery fee and service radius, weekly operating hours.
* **Inventory** - CRUD, CSV bulk import with per-row error reporting, full change
  history, reservation engine using `SELECT ... FOR UPDATE` so two customers
  cannot buy the same last unit.
* **Prescriptions** - manual item entry or a photographed prescription read by the OCR service (suggestions only; a human approves each item), edit while draft, confirm,
  private file uploads (JPG/PNG/PDF, size and magic-byte validation, checksums,
  authenticated streaming, never web-served).
* **Optimization** - persists a request, calls the solver over HTTP, validates
  and re-prices every returned plan from database prices, stores the three
  strategies, handles infeasible and solver-down cases explicitly.
* **Orders** - create from a plan with atomic stock reservation, itemised
  breakdown, the full state list (pending confirmation, pharmacy confirmation,
  reserved, payment pending, processing, ready for pickup / out for delivery,
  completed, plus cancelled and partially fulfilled), status timeline,
  configurable cancellation window, mock payment provider.
* **Pharmacy portal** - scoped order views (only their own allocation), confirm,
  reject with a reason, advance status.
* **Admin** - analytics, user suspension, pharmacy approval/suspension, order
  review, inventory monitoring, audit log, runtime platform configuration.
* **Cross-cutting** - Swagger on every endpoint, audit trail, structured error
  mapping, rate limiting, CORS, Helmet, upload limits, transactions.

61 API paths / 77 operations, documented in [`docs/api.md`](docs/api.md).

## Verification

What was actually executed while building this. No Docker daemon and no local
PostgreSQL were available in the build environment, so nothing below claims a
database run.

| Check | Result |
| --- | --- |
| `npm install` | 498 packages installed, lock file in sync (`npm ci --dry-run` clean) |
| `npx prisma validate` | schema valid |
| `npx prisma generate` | Prisma Client 6.19.3 generated |
| `npx prisma migrate diff --from-empty --to-schema-datamodel` | initial migration SQL generated (29 tables, 41 indexes) |
| `npm run build` | TypeScript build clean (strict null checks) |
| `npm test` | 7 suites, 31 tests passing |
| `node dist/main.js` | boots, maps every route, serves `/api/health` and `/api/docs`, returns 401 on protected routes without a token |
| OpenAPI dump | 61 paths, 77 operations |
| `npm run test:e2e` | written, needs your machine's compose stack |

## Documentation

* [`docs/architecture.md`](docs/architecture.md) - layers, auth, data model, concurrency, files
* [`docs/api.md`](docs/api.md) - every endpoint, conventions, error shape
* [`docs/optimization-methodology.md`](docs/optimization-methodology.md) - objective, constraints, who computes what
* [`docs/optimization-contract.md`](docs/optimization-contract.md) - the wire contract with the Python solver
* [`docs/local-setup.md`](docs/local-setup.md) - setup, seeding, tests, troubleshooting
* [`docs/deploy-vercel.md`](docs/deploy-vercel.md) - deploy all three services in one Vercel project (`vercel.json`, container runtime, Neon, the private binding, what does not work there)
* [`docs/deploy-render.md`](docs/deploy-render.md) - the earlier Render target from `render.yaml` (kept for reference)
* [`docs/known-limitations.md`](docs/known-limitations.md) - what V1 deliberately does not do

## Recommended next steps

1. Wire the Next.js app to the endpoints in `docs/api.md` (Arabic-first, RTL).
2. Replace the mock payment provider with a real Egyptian gateway (Paymob/Fawry)
   behind the existing payment-provider interface.
3. Move the reservation expiry sweep to BullMQ on the Redis instance already in
   the stack, so multiple API replicas are safe.
4. Add OCR behind the existing upload flow, keeping manual entry as the fallback.
5. Object storage for prescription files plus signed, short-lived URLs.
6. Column-level encryption and retention jobs for prescription data.
