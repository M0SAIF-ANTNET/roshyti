# Deploy روشيتي (Roshyti) on Vercel Services

The whole stack runs in **one Vercel project** as three **container services**
built from the Dockerfiles in this repo. One public domain, one deployment, one
rollback.

| Service | Root | Dockerfile | Public route | Notes |
| --- | --- | --- | --- | --- |
| `frontend` | `frontend/` | `frontend/Dockerfile` | `/` | Next.js standalone server |
| `backend` | `backend/` | `backend/Dockerfile` | `/api` | NestJS; runs `prisma migrate deploy` at start |
| `optimization-service` | `optimization-service/` | `optimization-service/Dockerfile` | **none** | FastAPI + OR-Tools + Tesseract; reachable only through the binding |

Routing and the private call between backend and solver live in `vercel.json` at
the repo root:

- `rewrites` are ordered most specific first: `/api/(.*)` → `backend`, then
  `/(.*)` → `frontend`. The service receives the original path, so the backend's
  global prefix `api` stays exactly what the frontend already calls.
- `optimization-service` has no rewrite, so it is private.
- The backend declares one binding:

  ```json
  { "type": "service", "service": "optimization-service", "format": "url", "env": "OPTIMIZATION_SERVICE_URL" }
  ```

  Vercel injects that URL at runtime. That is the variable the backend already
  reads, so nothing else sets it and no hostname is hardcoded.

Container Runtime is in **beta on all plans**, Hobby included. Each container is
a Vercel Function on Fluid compute: it scales with traffic and scales to zero
after 5 minutes idle.

## Ports: every container listens on 8080

Vercel routes to port 80 unless the project sets `PORT`. Environment variables
are project-wide, not per service, so **all three services must agree on one
port**. They do: each Dockerfile reads `$PORT` and falls back to its own default
(4000 / 8000 / 3000) so `docker compose` is unchanged. On Vercel set:

```
PORT=8080
```

Nothing binds a privileged port, so every image keeps running as a non-root user.

## Steps in the Vercel dashboard

1. **Add the database first.** Project → Storage → Marketplace → **Neon**. Connect
   it to the project and pick the region closest to your users. The integration
   writes `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct) into the
   project. Nothing to copy by hand.
   Neon supports PostGIS; the migration `20261222000100_postgis` enables it.
2. **Import the repository.** New Project → `M0SAIF-ANTNET/roshyti`. Leave Root
   Directory empty (the services are declared in `vercel.json`) and leave the
   build settings alone: each service builds from its own Dockerfile. If the
   dashboard insists on a Framework Preset, choose **Services**.
3. **Environment variables** (Settings → Environment Variables, Production and
   Preview). `DATABASE_URL` and `DATABASE_URL_UNPOOLED` come from step 1.

   | Variable | Value | Why |
   | --- | --- | --- |
   | `PORT` | `8080` | the port Vercel routes to, shared by all three containers |
   | `NODE_ENV` | `production` | |
   | `API_PREFIX` | `api` | must match the `/api` rewrite |
   | `JWT_ACCESS_SECRET` | `openssl rand -hex 48` | |
   | `JWT_REFRESH_SECRET` | `openssl rand -hex 48` | |
   | `PRESCRIPTION_SIGNING_SECRET` | `openssl rand -hex 48` | signed e-prescriptions |
   | `JWT_ACCESS_TTL` | `15m` | |
   | `JWT_REFRESH_TTL_DAYS` | `30` | |
   | `DEV_EXPOSE_RESET_OTP` | `false` | never expose the reset code online |
   | `RESET_OTP_TTL_MINUTES` | `15` | |
   | `OPTIMIZATION_SERVICE_TIMEOUT_MS` | `60000` | a cold solver container takes a few seconds |
   | `OCR_TIMEOUT_MS` | `60000` | |
   | `UPLOAD_DIR` | `/tmp/roshyti/uploads` | a Vercel container's root filesystem is read-only; `/tmp` is the only writable path |
   | `MAX_PRESCRIPTION_FILE_MB` | `4` | Vercel caps a request body at 4.5 MB |
   | `CORS_ORIGINS` | `https://<your-domain>` | not needed for same-origin calls; harmless and useful for local tools |
   | `RESERVATION_TTL_MINUTES` | `30` | |
   | `CANCELLATION_WINDOW_MINUTES` | `30` | |
   | `DEFAULT_DELIVERY_FEE` | `25` | |
   | `TRANSPORTATION_COST_PER_KM` | `6` | |
   | `PHARMACY_SPLIT_PENALTY` | `20` | |
   | `TIME_PENALTY_PER_MINUTE` | `0.5` | |

   Do **not** set `OPTIMIZATION_SERVICE_URL`, `NEXT_PUBLIC_API_URL` or
   `NEXT_PUBLIC_SITE_URL`:
   - `OPTIMIZATION_SERVICE_URL` is injected by the binding. Setting it by hand
     breaks the private route.
   - The frontend calls the API on its own origin under `/api`. Leaving
     `NEXT_PUBLIC_API_URL` unset is what makes the production build relative; a
     value there bakes an absolute host into the browser bundle.
   - `NEXT_PUBLIC_SITE_URL` falls back to the deployment URL. Set it only once a
     custom domain exists, for canonical and OpenGraph tags.

4. **Deploy.** The first build compiles three images. Expect several minutes: the
   solver image installs OR-Tools and Tesseract with the Arabic and English
   models.
5. **Check it.** `https://<deployment>/api/health` should answer
   `{"status":"ok","database":true,...}` and `https://<deployment>/api/docs`
   serves Swagger. The frontend is at `/`.
6. **Seed the demo data once** (there is no shell in a Vercel container, so run
   it from your machine against Neon). Use the **direct** string:

   ```bash
   cd backend
   npm ci
   DATABASE_URL="<DATABASE_URL_UNPOOLED>" DATABASE_URL_UNPOOLED="<DATABASE_URL_UNPOOLED>" npm run prisma:seed
   ```

   Demo accounts afterwards: `patient@roshyti.demo`, `pharmacy@roshyti.demo`,
   `admin@roshyti.demo`, password `Roshyti@1234`.

## Database details

- **Migrations run on every container start** (`npx prisma migrate deploy &&
  node dist/main.js`). `migrate deploy` uses `DATABASE_URL_UNPOOLED` because a
  PgBouncer in transaction mode cannot hold the session a migration needs; the
  API itself queries through the pooled `DATABASE_URL`. Both names are Neon's own,
  so the Vercel integration fills them and nothing has to be translated.
- If queries fail with `prepared statement "s0" already exists`, append
  `&pgbouncer=true` to `DATABASE_URL`. The API logs a warning at boot when it sees
  a `-pooler` host without that flag.
- Neon suspends an idle compute. The first request after a long quiet period pays
  a second or two of connect time.

## What does not work on Vercel

1. **Prescription uploads do not survive the instance.** `/tmp` is the only
   writable path and it belongs to one container instance. Files uploaded while
   an instance is warm stay readable from that instance; once it scales to zero
   or a new deployment replaces it, the bytes are gone and the API answers
   "This file is no longer available on this server". The database row remains,
   so the file list shows an entry that can no longer be downloaded. Fixing this
   properly means object storage (Vercel Blob or S3) plus signed URLs.
2. **Uploads are capped at 4.5 MB** by the platform, whatever
   `MAX_PRESCRIPTION_FILE_MB` says. That is why the recommended value is 4.
3. **The reservation sweep only runs while an instance is awake.** The sweep is
   an in-process `setInterval`; a scaled-to-zero deployment is not sweeping.
   Expired holds are released when the next request wakes an instance.
4. **A request is capped at 300 s.** A CP-SAT solve is limited to
   `SOLVER_TIME_LIMIT_SECONDS` (5 s by default), so this only matters for a
   pathological input.
5. **The solver image is large** (Python + OR-Tools + Tesseract + language
   models). If a build fails with a function-size error, enable Large Functions
   with `VERCEL_SUPPORT_LARGE_FUNCTIONS=1`; new projects are eligible by default.
6. **One region.** Vercel runs a single region per deployment (`iad1` unless
   changed). Pick the Neon region next to it.
7. **No WebSockets or long-lived streams** in this app; nothing here needs them.
8. **Cold starts.** A scaled-to-zero container answers the first request after a
   few seconds of start-up (Node boot, or Uvicorn plus OR-Tools import for the
   solver).

## Local check of the same containers

```bash
cp .env.example .env
docker compose up -d --build
docker compose run --rm backend node dist-seed/prisma/seed.js
```

`render.yaml` and `docs/deploy-render.md` describe the previous Render target and
are kept for reference; the Vercel setup does not use them.
