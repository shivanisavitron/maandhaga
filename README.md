# MAANDHAGA

Premium ethnic-fashion e-commerce platform.

| Part | Path | Stack | Dev URL |
|---|---|---|---|
| API | `backend/` | Java 21, Spring Boot 3.5, PostgreSQL 16 (Supabase in production), Flyway | http://localhost:8080 (Swagger: `/swagger-ui.html`) |
| Storefront | `storefront/` | React 19, TypeScript, Tailwind v4, Vite | http://localhost:5175 |
| Admin | `admin/` | React 19, TypeScript, Tailwind v4, Vite | http://localhost:5174 |
| DB (Docker) | `docker-compose.yml` | PostgreSQL 16 on host port **5433** | `localhost:5433` |
| Mail sink (Docker) | `docker-compose.yml` | Mailpit | inbox http://localhost:8025 |

PostgreSQL uses host port 5433 (not 5432) so it does not collide with a locally installed PostgreSQL or a Supabase CLI stack.
The container creates three databases: `maandhaga` (dev), `maandhaga_test` (integration tests) and `maandhaga_run` (live checks).
Connect with `psql "postgresql://<POSTGRES_USER>@localhost:5433/maandhaga"` (user and password are in `.env`).

## Prerequisites (Windows)

- JDK 21 (`java -version` must say 21). `scripts\backend.ps1` automatically uses a portable JDK in `%USERPROFILE%\tools\jdk-21*` if present.
- Node 20.19+ / 22.12+ (tested on 24), npm
- Docker Desktop (running)

## First-time setup (PowerShell, repo root)

```powershell
Copy-Item .env.example .env        # then edit .env: set real passwords and JWT_SECRET
docker compose up -d --wait        # PostgreSQL + Mailpit (first start pulls the images and creates the 3 databases)
cd storefront; npm install; cd ..
cd admin;      npm install; cd ..
```

Generate a JWT secret:

```powershell
[Convert]::ToBase64String((1..48 | ForEach-Object { Get-Random -Maximum 256 }) -as [byte[]])
```

## Run

```powershell
.\scripts\backend.ps1                      # API on :8080 (loads .env, runs Flyway migrations)
cd storefront; npm run dev                 # http://localhost:5175
cd admin;      npm run dev                 # http://localhost:5174
```

In dev the Vite servers proxy `/api` to the backend, so the browser makes same-origin calls.

## Build and test

```powershell
.\scripts\backend.ps1 test                 # JUnit against the docker-compose PostgreSQL (container must be healthy)
cd storefront; npm run build; npm run lint; npm test
cd admin;      npm run build; npm run lint; npm test
```

## Database: PostgreSQL locally, Supabase in production

Local development and tests use the `postgres:16` container above (`DB_URL=jdbc:postgresql://localhost:5433/maandhaga`; tests use
`jdbc:postgresql://localhost:5433/maandhaga_test`, wiped and re-migrated by Flyway at the start of every test run, so never point
`TEST_DB_URL` at a database you care about). Production uses a Supabase project's Postgres:

1. In the Supabase dashboard open Project settings > Database and copy the connection details.
2. Set `DB_URL=jdbc:postgresql://<host>:5432/postgres?sslmode=require`, `DB_USERNAME` and `DB_PASSWORD` on the backend host.
   Use the **direct** connection or the **session pooler** (port 5432). Do **not** use the transaction pooler (port 6543): it breaks
   Flyway and JDBC prepared statements.
3. Start the backend once: Flyway creates the schema and migration `V800` turns on Row Level Security (no policies) on every table and
   revokes the `anon` / `authenticated` API roles, so the Supabase REST API exposes nothing. The backend connects as the table owner and is
   unaffected. Details and rules for new migrations: `docs/schema.md`.

## Secrets

Never commit `.env`. Only `.env.example` (placeholders) is tracked. Payment (Razorpay) keys are intentionally not wired yet.

## Authentication (backend)

JWT access token (15 min, `Authorization: Bearer`) plus a rotating HttpOnly refresh cookie; roles `CUSTOMER < ADMIN < SUPER_ADMIN`.
Set `JWT_SECRET` (>= 32 bytes) and `SUPERADMIN_EMAIL` / `SUPERADMIN_PASSWORD` in `.env`: the first SUPER_ADMIN is created at startup
when none exists. Endpoints, error codes and the `TestAuth` test helper are documented in `docs/api/auth.md`.

## Catalog (backend)

Categories, products with size/colour variants, stock (inventory ledger with row locks), images, media library, reviews and the
`GET /api/v1/home` aggregate are documented in `docs/api/catalog.md`. In the `dev` profile `ProductDevDataSeeder` creates about 24
sample products (idempotent, placeholder images from `/placeholders`); catalog data in production comes only from the database.
Uploads go through `ImageStorage` (`IMAGE_STORAGE=local` stores under `UPLOAD_DIR`, served at `/media/**`).

## Admin operations (backend)

Dashboard figures (revenue, sales series, top products, low stock), customer management (search, block/unblock), review moderation and the
newsletter list with CSV export live under `/api/v1/admin` and are documented in `docs/api/adminops.md`, including the revenue definition
(orders in PLACED..DELIVERED) and the Indian-calendar bucketing.

## Checkout and orders (backend)

COD checkout, customer orders and admin order management are documented in `docs/api/orders.md`. Business switches (COD, COD limit, cancellation window, online payments) are the `site_settings` listed in `docs/PLAN.md` section 4. Online payments stay off (`payments.online.enabled=false`); a Razorpay adapter is a future `PaymentGateway` implementation in `com.maandhaga.payment`. Unpaid online orders (none exist yet) expire after `maandhaga.orders.pending-payment-timeout-minutes` (default 15). `POST /checkout` accepts an optional `Idempotency-Key` header so a double submit returns the first order. Migration `V500` needs `spring.flyway.out-of-order=true` (set in `application.yml`) on databases that already ran V800.
