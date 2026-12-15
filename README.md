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

## Cloudflare deployment

The storefront and admin are deployed as **Cloudflare Workers** (static assets plus a tiny proxy Worker). The Java backend cannot run on Workers, so it keeps running in Docker on a server and is reached through a Cloudflare Tunnel. The database is Supabase.

```
Browser ──> Worker (storefront / admin)
              ├─ static files (dist/)           served by Cloudflare
              └─ /api  /media  /placeholders ──> https://maandhaga-api.yashx.cloud ──(Tunnel)──> backend :8080 ──> Supabase
```

The browser only talks to the Worker's origin, so there is no CORS and cookies stay first-party.

### What is in the repo

| File | Purpose |
|---|---|
| `storefront/wrangler.jsonc`, `admin/wrangler.jsonc` | Worker config: assets directory `dist`, SPA fallback, `API_ORIGIN` variable |
| `storefront/worker/index.js`, `admin/worker/index.js` | Forwards `/api`, `/media`, `/placeholders` to `API_ORIGIN`, serves everything else as static files |
| `backend/Dockerfile`, `docker-compose.prod.yml` | Backend (and optional nginx frontends) in Docker, no local Postgres or mail container |

### Demo mode (everything on Workers, no backend)

`storefront/wrangler.jsonc` and `admin/wrangler.jsonc` currently use `"build": { "command": "npm run build:mock" }`. In this mode the API runs inside the browser (msw mock with sample data), so the site works with only the Workers: no backend, tunnel, database or environment variables. Nothing is saved: no real accounts, orders or admin changes.

To use the real backend instead, remove the `build` block from both `wrangler.jsonc` files (the dashboard build command `npm ci && npm run build` then builds the real-API version) and follow steps 1 to 4 below.

### 1. Run the backend in Docker (server)

1. Fill in `.env` with the Supabase connection (`DB_URL`, `DB_USERNAME`, `DB_PASSWORD`), `JWT_SECRET` and the other values from `.env.example`.
2. Set the public site hostnames in `docker-compose.prod.yml` (`CORS_ALLOWED_ORIGINS`, `APP_BASE_URL`, `API_PUBLIC_URL`). Include every hostname the Workers will be served from (storefront and admin).
3. Start it:

   ```bash
   docker compose -f docker-compose.prod.yml up -d --build backend
   ```

   Starting `backend` alone is enough when the frontends are on Workers. The `storefront` and `admin` services in that file are only for serving them locally from nginx.
4. Check it: `curl http://localhost:8080/api/v1/products` should return JSON. Start-up takes about 15 to 30 seconds (Flyway migrations run against Supabase).

Mail: there is no mail container. Point `MAIL_HOST`, `MAIL_PORT` and `MAIL_FROM` at a real SMTP provider, otherwise password-reset and order emails fail.

### 2. Expose the backend with a Cloudflare Tunnel

1. Zero Trust dashboard → **Networks → Tunnels** → create a tunnel, then install the connector on the server (`sudo cloudflared service install <token>`).
2. Add a **Public Hostname**: `maandhaga-api.yashx.cloud` → service `HTTP`, URL `localhost:8080`.
3. Make sure `cloudflared` and Docker start on boot: `systemctl enable docker cloudflared`.

A different API hostname is fine: change `API_ORIGIN` in both `wrangler.jsonc` files to match. Use a single-level subdomain (`xxx.yashx.cloud`), because the free Universal SSL certificate does not cover deeper levels.

### 3. Deploy the storefront and admin Workers

Connect the repo in the Cloudflare dashboard (**Workers & Pages → Create → Import a repository**) once per app:

| Setting | Storefront | Admin |
|---|---|---|
| Root directory | `storefront` | `admin` |
| Build command | `npm ci && npm run build` | `npm ci && npm run build` |
| Deploy command | `npx wrangler deploy` | `npx wrangler deploy` |

Every push to the production branch then rebuilds and redeploys.

To deploy from your machine instead (Node 20.19+; run `npx wrangler login` once):

```bash
cd storefront && npm ci && npm run deploy
cd ../admin   && npm ci && npm run deploy
```

Preview a Worker locally with `npm run cf:dev` (builds, then runs `wrangler dev`).

### Environment variables

**Worker (storefront and admin): one variable, no secrets.**

| Name | Type | Value | Where to set it |
|---|---|---|---|
| `API_ORIGIN` | Variable (plain text) | `https://maandhaga-api.yashx.cloud` (the tunnel hostname of the backend, no trailing slash) | Already set in `storefront/wrangler.jsonc` and `admin/wrangler.jsonc` under `vars`. Edit it there. |

If you set `API_ORIGIN` in the dashboard (Worker → Settings → Variables and Secrets) instead, remove it from `wrangler.jsonc` as well, otherwise the next deploy overwrites the dashboard value with the file's value.

No Worker secrets are needed: the Worker holds no keys, JWT secret or database credentials.

**Build settings (Workers Builds → Settings → Build → Variables):** none are required. Do **not** set `VITE_API_BASE_URL`, because the storefront and admin call `/api` on their own origin and the Worker forwards it. If the build picks the wrong Node version, add `NODE_VERSION` = `22`.

**Backend (server `.env`, not Cloudflare).** The Workers need these set correctly for the site to work end to end:

| Name | Value for this setup |
|---|---|
| `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` | Supabase connection (session pooler or direct, port 5432; never the 6543 transaction pooler) |
| `JWT_SECRET` | Random string of at least 32 bytes |
| `CORS_ALLOWED_ORIGINS` | Comma-separated public site hostnames, e.g. `https://maandhaga.yashx.cloud,https://admin.yashx.cloud` |
| `APP_BASE_URL` | Storefront URL, e.g. `https://maandhaga.yashx.cloud` (used in email links) |
| `API_PUBLIC_URL` | Public site URL that serves `/media`, e.g. `https://maandhaga.yashx.cloud` |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_FROM` | A real SMTP provider |
| `IMAGE_STORAGE` | `local` (Docker volume) or `cloudinary` with `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` |
| `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD`, `SUPERADMIN_NAME` | First admin account |
| `JWT_ACCESS_TTL_MINUTES`, `JWT_REFRESH_TTL_DAYS` | Token lifetimes (defaults 15 and 7) |

`POSTGRES_*` and `UPLOAD_DIR` are not used in this setup (no local Postgres; uploads go to `/data/uploads` in the container).

### 4. Attach the domains

1. If the hostname currently points at a Tunnel (an old public hostname or a `CNAME` to `*.cfargotunnel.com`), delete that hostname and its DNS record first, otherwise the custom domain cannot be added.
2. Worker → **Settings → Domains & Routes → Add → Custom domain**: `maandhaga.yashx.cloud` for the storefront, for example `admin.yashx.cloud` for the admin.
3. Add both hostnames to `CORS_ALLOWED_ORIGINS` (and `APP_BASE_URL` for the storefront) in `docker-compose.prod.yml`, then restart: `docker compose -f docker-compose.prod.yml up -d backend`.

### Checks and troubleshooting

| Symptom | Cause / fix |
|---|---|
| Page loads, no products or login | Backend or tunnel is down. Test `https://maandhaga-api.yashx.cloud/api/v1/products` directly |
| `502` on `/api` | The Worker reached Cloudflare but the tunnel has no healthy connector. Check `systemctl status cloudflared` |
| Error `1033` | The DNS record points to a tunnel that is not running. Its target must be `<running-tunnel-id>.cfargotunnel.com` |
| `403` / CORS errors on login or checkout | The site hostname is missing from `CORS_ALLOWED_ORIGINS` |
| Client-side route returns 404 on refresh | `not_found_handling` must stay `single-page-application` in `wrangler.jsonc` |
| Images missing | Uploads live in the `maandhaga-uploads` Docker volume. Back it up, or switch `IMAGE_STORAGE` to Cloudinary |

### Limits of the Workers free plan

- 100,000 requests per day per account. Every page load, asset request and API call through a Worker counts. Static assets themselves are free and unlimited, but the `/api` calls run the Worker.
- 10 ms CPU time per request. The proxy does almost no work, so this is fine.
- The backend still needs an always-on machine. To avoid depending on a home server, run the backend on a small VPS or a free-tier VM and run `cloudflared` there.
