# Architecture

روشيتي (Roshyti) is a modular monolith: one NestJS process, one PostgreSQL database, one
Python solver service, one Next.js app. Each part can be deployed and tested on
its own, and the backend never needs the other two to boot.

```
┌────────────────┐   REST/JSON   ┌──────────────────────┐   HTTP    ┌────────────────────────┐
│  Next.js (RTL) │ ────────────► │  NestJS API (modular)│ ────────► │ Python solver (OR-Tools)│
└────────────────┘               └──────────┬───────────┘           └────────────────────────┘
                                            │ Prisma
                                     ┌──────▼──────┐      ┌───────┐
                                     │ PostgreSQL  │      │ Redis │  (cache / future jobs)
                                     │  + PostGIS  │      └───────┘
                                     └─────────────┘
```

## Backend layers

| Layer | Where | Responsibility |
| --- | --- | --- |
| HTTP | `src/modules/*/*.controller.ts` | routing, DTO validation, Swagger, role decorators |
| Application | `src/modules/*/*.service.ts` | business rules, transactions, ownership checks |
| Domain helpers | `src/common/pricing`, `src/modules/orders/order-state.machine.ts`, `src/modules/pharmacies/operating-hours.ts` | pure functions that hold the money, state and time rules; unit-tested without a database |
| Data | `src/prisma`, `prisma/schema.prisma` | Prisma client, 29 models, migrations |
| Cross-cutting | `src/common/{guards,filters,audit,utils}` | JWT guard, role guard, error mapping, audit trail, money/geo/CSV helpers |

Modules: `auth`, `customers`, `medicines`, `pharmacies`, `inventory`,
`prescriptions`, `optimization`, `orders`, `pharmacy-portal`, `admin`,
`notifications`, `platform` (runtime config), `health`.

## Request lifecycle

1. `helmet`, CORS, then a global `ValidationPipe` (whitelist + forbid unknown
   properties, implicit conversion for query strings).
2. `JwtAuthGuard` — every route needs a bearer token unless marked `@Public()`.
   The strategy re-reads the user on each request, so a suspended account loses
   access immediately instead of when its token expires.
3. `RolesGuard` — checks `@Roles(...)` metadata. `ADMIN` is not a super-role; a
   route that says `PHARMACY` really means pharmacy.
4. `ThrottlerGuard` — 240 requests/minute per IP by default, tighter on auth
   routes (5–10/minute).
5. Controller → service → Prisma. Failures land in `AllExceptionsFilter`, which
   returns one JSON shape and maps Prisma codes (`P2002` → 409, `P2025` → 404,
   `P2003` → 400) without leaking SQL or stack traces.

## Authentication

* Passwords: bcrypt, 10 rounds.
* Access token: JWT, 15 minutes, `{ sub, email, role, type: 'access' }`.
* Refresh token: opaque 384-bit random value, stored **only as a SHA-256 hash**,
  rotated on every use and grouped in a family. Replaying a rotated token revokes
  the family (theft detection). 30-day lifetime.
* Lockout: 5 failed logins lock the account for 15 minutes.
* Password reset: 6-digit code, bcrypt-hashed, 15-minute lifetime, 5 attempts.
  In development the code is returned in the API response and labelled
  `devOnlyOtp`, because V1 has no SMS/email gateway. In production it is never
  returned.
* Roles are a table (`roles`) with a `RoleName` enum column, so the schema keeps
  the `Roles` model the specification asked for while the guard still reads a
  single enum value.

## Data model

29 models, 19 enums, UUID primary keys, `Decimal(10,2)`/`Decimal(12,2)` money,
`Decimal(9,6)` coordinates, `createdAt`/`updatedAt` on mutable tables.

Groups:

* **Identity**: `Role`, `User`, `CustomerProfile`, `Address`, `RefreshToken`,
  `PasswordResetToken`.
* **Pharmacy**: `Pharmacy`, `PharmacyStaff`, `PharmacyOperatingHours`.
* **Catalogue**: `Medicine`, `MedicineIdentifier`.
* **Prescription**: `Prescription`, `PrescriptionItem`, `PrescriptionFile`.
* **Inventory**: `Inventory`, `InventoryHistory`, `InventoryReservation`.
* **Optimization**: `OptimizationRequest`, `FulfillmentPlan`, `FulfillmentPlanItem`.
* **Order**: `Order`, `OrderItem`, `PharmacyOrderAllocation`, `Payment`,
  `DeliveryTask`, `OrderStatusEvent`.
* **Platform**: `Notification`, `AuditLog`, `PlatformConfig`.

### Money

Never floats. Every calculation goes through `src/common/pricing/plan-pricing.ts`
using `Prisma.Decimal` with half-up rounding to piastres. Money leaves the API as
a fixed 2-decimal string.

### Geospatial

Latitude/longitude live in Prisma as `Decimal(9,6)`. Migration
`20261222000100_postgis` adds a `geography(Point,4326)` column with a trigger that
keeps it in sync, plus GiST indexes, so radius queries and map layers can use
PostGIS. Application-side distance uses the same haversine formula in
`src/common/utils/geo.ts`, so both agree.

## Concurrency: no overselling

Two customers checking out the last unit at the same moment is the failure mode
that matters most here, so it is handled explicitly in
`InventoryService.reserveLines`:

1. The whole checkout runs in one interactive transaction: order, items,
   allocations, payment row, status event, reservations.
2. Each inventory row is locked with `SELECT ... FOR UPDATE` **before** it is
   read, so the second transaction blocks instead of reading stale stock.
3. Available stock is `quantity - reservedQuantity`. If it is short, the service
   throws `409 INSUFFICIENT_STOCK` with the requested and available numbers, and
   the transaction rolls back, leaving no partial order.
4. Lines are locked in a stable order (sorted by inventory id) so two multi-line
   orders cannot deadlock each other.
5. Reservations carry `expiresAt`. A sweep every 60 seconds releases expired
   holds; a pharmacy confirming an allocation extends its hold to 24 hours.

## Prescription files

Uploads go through `multer` into a temp directory, then: MIME allow-list
(JPG/PNG/PDF), size limit (10 MB default), **magic-byte check** so a renamed
`.exe` cannot pass, SHA-256 checksum, and a random stored name under
`UPLOAD_DIR/<prescriptionId>/`. Nothing is served statically: downloads stream
through `GET /prescriptions/:id/files/:fileId`, which checks ownership first and
sets `Cache-Control: private, no-store`.

## Observability and audit

`AuditService` writes append-only rows for registrations, logins (including
failures), orders, cancellations, pharmacy approvals and admin changes. A failed
audit write is logged and swallowed so it can never break the business
operation. `/api/health` reports database reachability instead of pretending the
service is fine.
