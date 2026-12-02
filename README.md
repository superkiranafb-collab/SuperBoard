# SuperBoard — Retail Business Suite

Live demo: https://superboard-cyan.vercel.app · A complete ERP for Indian retail/FMCG businesses (SuperGate demo data, Vadodara).


A complete Enterprise Resource Planning app built with **Next.js 15 + React 19 + Prisma + PostgreSQL + Tailwind CSS**.

## Features

- **Auth** — JWT (jose) + bcryptjs, role-based users (Admin / Manager / Staff)
- **Dashboard** — SuperBoardGate-style retail workspace: KPI cards with WoW/MoM deltas, Month/Quarter/Year sales overview chart, sales-goal radial gauge, recent orders and top product tiles (all wired to live data)
- **Global search** — top-bar search across products, orders, purchases, customers, suppliers, team and invoices (`/search?q=…`)
- **Inventory** — products, categories, stock levels, reorder alerts, margins
- **Sales** — sales orders with line items, stock deduction, auto-invoice, status workflow
- **Purchases** — purchase orders from suppliers, stock receiving
- **Customers & Suppliers** — full CRUD with purchase history
- **Employees (HR)** — departments, roles, salaries, status
- **Finance** — invoices, partial payments, expenses, receivables
- **Reports** — monthly sales, top products, inventory valuation, CSV export
- **Settings** — company profile, user management, password change

## Quick start (local, no Docker)

```bash
pnpm install

# Terminal 1 — local Postgres via PGlite (WASM)
pnpm pg:local

# Terminal 2 — database + demo data + your admin + app
pnpm db:push
pnpm db:seed     # sample products/orders (no login accounts are seeded)
ADMIN_EMAIL=admin@local.dev ADMIN_PASSWORD='change-me-123' pnpm create:admin
pnpm dev
```

Open http://localhost:3000

## Quick start (Docker Postgres)

```bash
docker compose up -d
# set DATABASE_URL=postgresql://postgres:postgres@localhost:5432/supergate in .env
pnpm db:push
pnpm db:seed
ADMIN_EMAIL=admin@local.dev ADMIN_PASSWORD='change-me-123' pnpm create:admin
pnpm dev
```

## Deploy (Vercel + hosted Postgres)

The app is a standard Next.js 15 app — it deploys to Vercel out of the box, but it needs a **persistent** Postgres. PGlite is dev-only.

1. Create a free Postgres (e.g. [Neon](https://neon.tech)): you'll get a `postgresql://…?sslmode=require` URL.
2. In the Vercel project → Settings → Environment Variables, set:
   - `DATABASE_URL` — the Neon URL (**do not** add the PGlite-only `pgbouncer` / `connection_limit` params)
   - `JWT_SECRET` — a long random string (`openssl rand -base64 32`)
3. One-time database setup from a local checkout against the same URL:

   ```bash
   DATABASE_URL="<your-neon-url>" pnpm db:push
   DATABASE_URL="<your-neon-url>" ADMIN_EMAIL=you@company.com ADMIN_PASSWORD='long-random' pnpm create:admin
   ```

4. Push to the connected branch — Vercel builds (`pnpm install` → `pnpm build`) and serves the app.

Alternative: any Node host with Docker (`docker compose up -d` for Postgres, then `pnpm build && pnpm start`).

## Neon services (production)

The Vercel deployment is wired to Neon. Production services are declared in `neon.ts` and applied with `neon deploy`; env vars are pulled with `neon env pull`:

| Service | How it is used |
| --- | --- |
| **Postgres** (`neondb`, production branch) | System of record — Prisma. Pooled URL at runtime, `DATABASE_URL_UNPOOLED` for introspection/migrations (`directUrl`). |
| **Neon Auth** (Managed Better Auth) | Provisioned with `auth: true`. The app deliberately keeps its existing JWT (jose) sessions — the neon-auth skill keeps a working provider. Un-migrate on request. |
| **Object Storage** (private `uploads` bucket) | Settings → Documents — upload/list/delete of company files (invoices, GST certificates). Served via 1-hour presigned URLs. API: `/api/documents`. |
| **Realtime** | Dashboard → Live Orders — `useLiveQuery` over a sealed query (`POST /api/realtime/seal`), pushed on every committed transaction. |
| **AI Gateway** | Dashboard → AI Insight — `/api/ai/insights` reads live sales numbers and asks the gateway for one verdict. Models unlock once the organization buys prepaid AI Gateway credits (Free plan works). |
| **Functions** | `hello` (see `hello.ts`) — Settings → Neon services pings it live via `/api/functions/hello`. Extend the same way for jobs/webhooks. |

Re-provision or re-pull anytime with the Neon CLI:

```bash
neon deploy      # reconcile neon.ts against the production branch
neon env pull    # refresh .env from the branch
```

## Fresh install (no demo data)

A clean database starts empty. After `pnpm db:push`, create the first admin:

```bash
ADMIN_EMAIL=you@company.com ADMIN_PASSWORD='long-random' pnpm create:admin
```

Sign in, then add staff under **Settings → User accounts**. For a local demo, `pnpm db:seed` loads sample data (it wipes first and **refuses to run against non-localhost databases** unless `ALLOW_DEMO_SEED=1`).

## Scripts

| Command        | Description                              |
|----------------|------------------------------------------|
| `pnpm dev`     | Start dev server on port 3000            |
| `pnpm build`   | Prisma generate + production build       |
| `pnpm pg:local`| Start PGlite Postgres on port 5433       |
| `pnpm db:push` | Push Prisma schema to database           |
| `pnpm db:seed` | Seed demo business data (local; users untouched) |
| `pnpm db:studio` | Open Prisma Studio                    |

## Database notes & troubleshooting

- **Local dev uses PGlite** (embedded WASM Postgres) on port **5433** — no Docker required. Data persists to `data/pglite/`.
- **`pgbouncer=true` in `DATABASE_URL` is required** with PGlite: it shares a single Postgres session across socket connections, and Prisma's named prepared statements (`s0`, `s1`, …) collide across clients (`42P05 prepared statement "s0" already exists`). `connection_limit=1` is also recommended. When pointing at the Docker Postgres on port 5432, drop both parameters.
- **Production in this sandbox runs `pnpm build && pnpm start`** (the dev server can exhaust the sandbox's ~2 GB RAM). Both processes must be up: `node scripts/pg-local.mjs` and `next start --port 3000`.
- **Server actions**: mutations (create order, record payment, CRUD, …) are Next.js Server Actions. They work in the browser out of the box (React flight protocol) and also via plain no-JS form posts (MPA semantics — e.g. progressive enhancement). Manual `curl` testing of actions must either omit the `Next-Action` header (MPA style: `-F '$ACTION_ID_<id>='`) or use the flight protocol (`-H "Next-Action: <id>" -F '0=[]'`); sending a `$ACTION_ID_*` field **with** the header is invalid and returns `500 [Error: Connection closed.]`. Action IDs are 42-char hex — extract them verbatim from the rendered page.
- **Adding/editing entities**: after any write the relevant path is revalidated automatically; if a value looks stale, hard-refresh.
- Changing `.env` or `prisma/schema.prisma` requires an app restart (and `pnpm db:push` for schema changes).

## Project layout

```
src/
  app/(erp)/          # authenticated modules (dashboard, inventory, sales, purchases,
                      #   customers, suppliers, employees, finance, reports, settings, search)
  app/api/auth/       # login/logout API routes (JWT cookie)
  app/login/          # split-screen login
  components/         # shared UI (forms, charts as pure SVG, layout shell, …)
  lib/                # db (Prisma singleton), auth (jose JWT), actions (Server Actions), utils
prisma/
  schema.prisma       # 13 models
  seed.ts             # Indian demo dataset (22 products worth of FMCG, Vadodara customers…)
scripts/
  pg-local.mjs        # PGlite socket server on 127.0.0.1:5433
```

