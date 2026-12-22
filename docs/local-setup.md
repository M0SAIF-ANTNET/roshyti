# Local setup

## Prerequisites

* Docker Engine with Compose v2 (for the full stack)
* Node.js 22 and npm (only needed for running the backend outside Docker)
* Python 3.10+ (only needed to run the solver outside Docker)

## 1. Full stack with Docker Compose

```bash
cp .env.example .env          # then edit the secrets
docker compose up -d --build
```

This starts:

| Service | URL |
| --- | --- |
| frontend | http://localhost:3000 |
| backend API | http://localhost:4000/api |
| Swagger UI | http://localhost:4000/api/docs |
| optimization service | http://localhost:8000/docs |
| PostgreSQL (PostGIS) | localhost:5432 |
| Redis | localhost:6379 |

The backend container applies `prisma migrate deploy` on start, so the schema and
the PostGIS columns exist before the API accepts traffic.

## 2. Seed the demo data

```bash
docker compose run --rm backend node dist-seed/prisma/seed.js
```

Creates 10 simulated pharmacies around Greater Cairo, 50 simulated medicines,
roughly 250 inventory rows with different prices and stock, three sample
prescriptions, saved addresses, platform config, and one demo account per role.
Every simulated row carries `isSimulated: true`.

## 3. Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Patient | `patient@roshyti.demo` | `Roshyti@1234` |
| Patient | `patient2@roshyti.demo` | `Roshyti@1234` |
| Pharmacy owner | `pharmacy@roshyti.demo` (pharmacy 1) | `Roshyti@1234` |
| Pharmacy owners | `pharmacy2@roshyti.demo` … `pharmacy10@roshyti.demo` | `Roshyti@1234` |
| Admin | `admin@roshyti.demo` | `Roshyti@1234` |

## 4. Backend without Docker

```bash
cd backend
cp .env.example .env          # point DATABASE_URL at a reachable PostgreSQL with PostGIS
npm ci
npx prisma migrate deploy
npm run seed:prod             # or: npm run prisma:seed (ts-node)
npm run start:dev             # build + run
```

Health check: `curl http://localhost:4000/api/health` →
`{"status":"ok","database":true,...}`. If the database is unreachable the API
still boots and reports `"database": false` instead of pretending it is healthy.

## 5. Tests

```bash
cd backend
npm test                      # 7 unit suites, 31 tests, no database needed
npm run test:e2e              # needs the compose stack + seed + solver running
```

Unit tests cover the money model, the order state machine, reservation
concurrency, the role guard, operating hours and the CSV parser, all with a
mocked Prisma client.

The e2e suite drives the real API: registration, refresh rotation and replay
revocation, role enforcement, catalogue, prescription → plan → order → pharmacy
confirmation → completion, and the last-unit race between two patients.

## 6. Useful commands

```bash
docker compose logs -f backend               # API logs
docker compose exec backend npx prisma studio # optional, needs the CLI
docker compose down -v                       # wipe the database volume
docker compose run --rm backend npx prisma migrate deploy
```

## 7. Troubleshooting

* **`P1001: Can't reach database server`** — PostgreSQL is not up yet, or
  `DATABASE_URL` still points at `localhost` from inside a container. Inside
  compose the host is `postgres`, not `localhost`.
* **Optimization returns `503`** — the Python service is not running. Start it
  with `docker compose up -d optimization-service` and check
  `http://localhost:8000/health`.
* **`403 Pharmacy is PENDING`** — a newly registered pharmacy needs an admin to
  approve it (`POST /api/admin/pharmacies/:id/approve`) before it can manage
  inventory or receive orders.
