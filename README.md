# روشيتي · Roshyti

Prescription fulfillment platform for Egypt. A patient brings a prescription -
typed, photographed, or issued electronically by a doctor - and Roshyti compares
pharmacy inventory across Greater Cairo to return complete purchasing plans: lowest total cost, fastest fulfilment, fewest pharmacies. The chosen plan
becomes an order that pharmacies confirm item by item.

Arabic-first interface, full RTL, EGP, Egyptian phone numbers and addresses.
Four roles: patient, doctor, pharmacy, administrator.

## Stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js (App Router), React, TypeScript, Tailwind, shadcn/ui, TanStack Query, Leaflet/OpenStreetMap |
| Backend | NestJS 11, TypeScript, REST, Prisma 6, Swagger |
| Database | PostgreSQL 16 + PostGIS |
| Optimization | Python, FastAPI, Google OR-Tools (CP-SAT) |
| OCR | Python, FastAPI, Tesseract (Arabic + English) |
| Infra | Docker Compose, environment-based configuration |

## Repository layout

```
roshyti/
  backend/                NestJS API, Prisma schema, migrations, seed, tests
    prisma/schema.prisma  full data model
    prisma/migrations/    initial schema, PostGIS geography, doctor e-prescriptions
    src/modules/          auth, customers, medicines, pharmacies, inventory,
                          prescriptions, doctor, optimization, orders,
                          pharmacy-portal, admin, notifications, platform
    test/                 end-to-end suite (real database + solver)
  frontend/               Next.js app
  optimization-service/   FastAPI + OR-Tools solver, and the prescription OCR endpoint
  infrastructure/         database init scripts
  docs/                   architecture, API, optimization, deployment, limitations
  docker-compose.yml
  render.yaml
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
* Solver and OCR http://localhost:8000/docs

The seed script creates a local working set: pharmacies, a medicine catalogue,
inventory with varied prices and stock, patients, prescriptions and orders, plus
one account per role so every screen has something behind it. Change those
credentials before exposing an instance to the internet.

Full instructions, host-only setup and troubleshooting: [`docs/local-setup.md`](docs/local-setup.md).

## What is implemented

* **Auth** - register (patient, doctor, pharmacy), login by email or Egyptian
  mobile, JWT access tokens, opaque rotating refresh tokens with family
  revocation on replay, logout, password reset, account lockout, role-based
  access control.
* **Doctor accounts** - licensed doctors register with their licence number and
  clinic details, an administrator approves them, and only then can they issue
  prescriptions.
* **Electronic prescriptions** - a doctor issues a prescription in the platform.
  It is signed server-side with an HMAC over its clinical content and carries a
  short verification code. Anyone can check that code at a public endpoint and
  see the doctor, the licence and the issue date; changing a quantity or the
  signature invalidates it. A doctor can hand it to a patient by phone, email or
  a claim code the patient redeems.
* **Prescription photos** - a patient uploads an image or PDF, the OCR service
  reads it and returns ranked candidate medicines matched against the catalogue.
  Every suggestion is accepted by the patient one at a time; nothing is added
  automatically. Blurred or dark photos are refused with a reason instead of
  guesses, and the same photo uploaded twice is detected. The service never
  claims a paper prescription is authentic - the pharmacy checks the physical
  prescription before dispensing, and that check is recorded.
* **Prescription-required enforcement** - a medicine flagged as requiring a
  prescription cannot be planned or ordered without a confirmed prescription for
  that patient. The refusal names the blocking medicines. Over-the-counter
  medicines can be bought directly in a basket with no prescription.
* **Customers** - profile, saved addresses with coordinates, default address.
* **Catalogue** - medicine catalogue with search by brand, generic name,
  ingredient, manufacturer or barcode, and per-pharmacy availability that only
  shows stock-backed offers.
* **Pharmacies** - public directory with distance filter and open-now state,
  self-service profile, delivery fee and service radius, weekly operating hours.
* **Inventory** - CRUD, CSV bulk import with per-row error reporting, full change
  history, reservation engine using `SELECT ... FOR UPDATE` so two customers
  cannot buy the same last unit.
* **Optimization** - persists a request, calls the solver over HTTP, validates
  and re-prices every returned plan from database prices, stores the three
  strategies, handles infeasible and solver-down cases explicitly.
* **Orders** - created from a plan with atomic stock reservation, itemised
  breakdown, the full status list, status timeline, configurable cancellation
  window, and a payment-provider interface with a sandbox implementation.
* **Pharmacy portal** - scoped order views (only their own allocation), confirm,
  reject with a reason, advance status, prescription check before dispensing.
* **Admin** - analytics, user suspension, doctor and pharmacy approval, order
  review, inventory monitoring, audit log, runtime platform configuration.
* **Cross-cutting** - Swagger on every endpoint, audit trail, structured error
  mapping, rate limiting, CORS, Helmet, upload limits, transactions.

Every endpoint is documented in [`docs/api.md`](docs/api.md) and
[`docs/api-doctors-prescriptions.md`](docs/api-doctors-prescriptions.md).

## Verification

| Check | Result |
| --- | --- |
| `npx prisma validate` / `generate` | schema valid, client generated |
| Migrations applied to PostgreSQL 16 + PostGIS | applied, seed runs clean |
| `npm run build` | TypeScript build clean |
| `npm test` | 43 unit tests passing |
| `optimization-service` `pytest` | 51 tests passing |
| `frontend` `tsc`, `eslint`, `vitest` | clean, 34 tests passing |
| Live HTTP checks | doctor approval, signed prescription, tamper rejection, prescription-required refusal, OTC purchase, OCR on a printed Arabic page and on a blurred one |

The full transcript of those HTTP checks is in
[`docs/verification-transcript.md`](docs/verification-transcript.md).

## Documentation

* [`docs/architecture.md`](docs/architecture.md) - layers, auth, data model, concurrency, files
* [`docs/api.md`](docs/api.md) - every endpoint, conventions, error shape
* [`docs/api-doctors-prescriptions.md`](docs/api-doctors-prescriptions.md) - doctor, e-prescription, OCR and direct purchase endpoints
* [`docs/optimization-methodology.md`](docs/optimization-methodology.md) - objective, constraints, who computes what
* [`docs/optimization-contract.md`](docs/optimization-contract.md) - the wire contract with the Python solver
* [`docs/local-setup.md`](docs/local-setup.md) - setup, seeding, tests, troubleshooting
* [`docs/deploy-render.md`](docs/deploy-render.md) - deploy the whole stack on Render from `render.yaml`
* [`docs/known-limitations.md`](docs/known-limitations.md) - what V1 deliberately does not do

## Roadmap

1. Replace the sandbox payment provider with a real Egyptian gateway
   (Paymob/Fawry) behind the existing interface.
2. Move the reservation expiry sweep to a job queue so multiple API replicas are
   safe.
3. Object storage for prescription files with signed, short-lived URLs.
4. Column-level encryption and retention jobs for prescription data.
5. Handwriting recognition, with the manual path kept as the fallback.
