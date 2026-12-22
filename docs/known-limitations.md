# Known limitations (V1)

Honest list. Nothing here is hidden in the code.

## Product scope

1. **No OCR.** Prescription data is entered manually. The upload path stores the
   image/PDF securely and the API returns `ocr: "Manual entry only in V1"` — it
   never pretends to have extracted text.
2. **Payments are mocked.** `MockPaymentProvider` always approves. No card
   number, CVV or expiry is accepted, stored or logged anywhere. Cash on delivery
   is the only "real" method.
3. **No SMS or email delivery.** Password reset generates a 6-digit code and, in
   development only (`DEV_EXPOSE_RESET_OTP=true`), returns it in the response.
   Nothing is actually sent. Order notifications are in-app rows only.
4. **No delivery fleet.** `DeliveryTask` exists in the schema but no courier
   assignment, tracking or routing is implemented.
5. **No substitution engine.** If a brand is unavailable the plan reports it as
   missing. This is deliberate — the platform must not suggest clinical
   alternatives.

## Engineering

6. **Reservation sweep is in-process.** A `setInterval` inside the API releases
   expired holds. With more than one replica this must move to a queue
   (BullMQ on the Redis instance that is already in the stack) or a database job.
7. **Redis is provisioned but unused.** It is there for caching and jobs; V1
   reads everything from PostgreSQL.
8. **Rate limiting is per-process in memory** (`@nestjs/throttler`). Behind
   multiple replicas the effective limit multiplies.
9. **PostGIS columns are outside Prisma.** `geography` columns and the sync
   trigger are added by migration SQL, not modelled in `schema.prisma`, because
   Prisma has no native PostGIS type. Application distance maths uses haversine,
   which agrees with PostGIS to ~1 m.
10. **Prescription files live on a local volume**, not object storage. Horizontal
    scaling would need S3-compatible storage plus signed URLs.
11. **Multi-pharmacy order completion is coarse.** When several pharmacies serve
    one order, the order-level status follows the pharmacy that advances it;
    per-allocation status is tracked separately, but "some pharmacies delivered,
    others not" only surfaces as `PARTIALLY_FULFILLED` when an allocation is
    rejected, not when delivery is merely slow.
12. **No refund ledger.** Cancelling a paid mock order marks the payment
    `REFUNDED`; there is no double-entry accounting.
13. **Admin cannot change a user's role** through the API (only status and
    name), because changing PATIENT ↔ PHARMACY would orphan pharmacy links.
14. **API messages are English.** Arabic is a frontend concern; the data model
    and seed content are Arabic-ready (UTF-8, RTL-safe strings), and error
    messages are structured so the UI can localise them.
15. **No PII encryption at rest** beyond bcrypt for passwords and hashing for
    reset codes. Sensitive healthcare data in a real deployment needs
    column-level encryption, retention jobs and an access review — the audit
    trail and role guards are the starting point, not the finish line.
16. **Search is `ILIKE`-based**, not full-text ranked. `pg_trgm` is enabled in
    the database for a future `similarity()` upgrade.
17. **No refresh-token binding** to device fingerprint, and no "sign out all
    devices" button (the endpoint exists internally: `revokeAllForUser`).

## Ownership boundaries in this build

18. **`frontend/` and `optimization-service/` are owned by other agents** in this
    build. The backend, schema, seed, compose file and docs are complete and
    verified here; the compose `frontend` service expects a Dockerfile in
    `frontend/` and the `optimization-service` service expects one in
    `optimization-service/`.
19. **Docker was not runnable in the build environment** (no daemon, no local
    PostgreSQL). What was verified is listed in the top-level README: dependency
    install, `prisma validate`, `prisma generate`, `prisma migrate diff`, the
    TypeScript build, 31 unit tests, a real boot of the compiled server with
    Swagger and guards, and the generated OpenAPI document. The compose stack and
    the e2e suite are written to run on your machine.
