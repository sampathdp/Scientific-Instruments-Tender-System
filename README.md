# Scientific Instruments BMS — Tender, Procurement, Sales & Financial Management (DEMO)

> **Demonstration system.** Scientific Instruments (Pvt) Ltd, its customers, suppliers, products, tenders and
> tender awards are fictional. No real institution's name, logo or award is represented. Amounts are in LKR and
> business dates use the Asia/Colombo time zone.

A full-stack business management system for a medical equipment supplier: tenders and quotations, customer
purchase orders, purchasing (purchase requests → supplier quotations → supplier POs → goods receipts → supplier
invoices → supplier payments), inventory with serial numbers and batches, deliveries and installations, invoices
and credit notes, customer payments, 15 management reports, notifications and an audit trail.

| Part | Stack |
|---|---|
| `backend/` | Laravel 12, PHP 8.2+ (8.3 recommended), MySQL 8.4 (MariaDB 10.4+ works locally), Sanctum SPA auth, dompdf, Pest |
| `frontend/` | Next.js 15 (App Router), React 19, TypeScript strict, Tailwind CSS 4, Radix UI primitives, TanStack Query & Table, React Hook Form + Zod, Recharts, Vitest, Playwright |
| `docs/` | Architecture, database (ERD), API (OpenAPI), workflows and profit definitions, deployment |

## Quick start (local)

Prerequisites: PHP 8.2+ with `pdo_mysql`, `bcmath`, `gd`, `zip`, `mbstring`; Composer 2; Node.js 20+; MySQL 8.4 or MariaDB.

```bash
# 1. Database
mysql -u root -p -e "CREATE DATABASE medicore CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
                     CREATE DATABASE medicore_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

# 2. Backend (http://localhost:8000)
cd backend
composer install
cp .env.example .env            # set DB_USERNAME / DB_PASSWORD
php artisan key:generate
php artisan migrate:fresh --seed  # schema + demo data (about a minute)
php artisan serve --port=8000

# 3. Frontend (http://localhost:3000) – in a second terminal
cd frontend
npm install
cp .env.example .env.local      # BACKEND_URL=http://127.0.0.1:8000 (server-side only)
npm run dev                     # or: npm run build && npm start
```

Open http://localhost:3000. The browser only talks to the Next.js origin; Next.js proxies `/api/*` and
`/sanctum/*` to Laravel, so session cookies stay first-party and no secret is exposed to the browser.

Optional: run `php artisan schedule:work` (or a cron entry for `php artisan schedule:run`) so the hourly
`medicore:scan` command expires quotations, flags overdue invoices and raises deadline/low-stock notifications.
The demo seeder already runs it once.

## Demo accounts

All accounts use the password **`Admin@123`** (demo only — the seeder refuses to run in production unless
`DEMO_SEED_ALLOWED=true` is set deliberately).

| Role | Email | Name | Can do |
|---|---|---|---|
| Super Administrator | admin@medicore.demo | Ruwan Jayasinghe | Everything, users & roles, settings |
| Management | manager@medicore.demo | Dilani Wickramasinghe | Read everything, approve quotations, record customer awards, PO status, financial reports, audit log |
| Salesperson | sales@medicore.demo | Kasun Perera | Customers, tenders, quotations, customer POs, operational reports |
| Salesperson | nimali@medicore.demo | Nimali Fernando | As above (second salesperson for performance reports) |
| Finance Officer | finance@medicore.demo | Chamari Silva | Invoices, credit notes, customer payments, supplier invoices & payments, financial reports |
| Purchasing Officer | purchasing@medicore.demo | Tharindu Bandara | Suppliers, purchasing workflow, goods receipts, stock adjustments |
| Operations Officer | operations@medicore.demo | Saman Kumara | Deliveries, dispatch, proof of delivery, installations, PO status |

Permissions are enforced by the API on every request (route middleware, policies and service-level checks); the
UI only hides what a role cannot use. Role permissions can be edited in **Users & roles → Roles & permissions**.

## Suggested demo script (≈15 minutes)

1. **Dashboard** (admin) — KPIs, sales/cost/collections trend, win rate, receivables ageing, alerts.
2. **Tenders** — pipeline board; open a tender with an approaching closing date.
3. **Quotation** (sales) — *Quotations → New*: pick a customer and products; totals preview live, the server
   recalculates on save. *Request approval*.
4. **Approval** (manager) — *Approve & submit*; then *Customer approved* to record the award. Preview the PDF.
5. **Convert** (sales) — *Convert to customer PO* (allowed once; a second conversion is refused).
6. **Fulfil** (operations) — confirm the PO, *New delivery* for part of the quantity, *Dispatch* (stock is issued,
   serial numbers required for serialised equipment), *Confirm delivery*, schedule/complete installation.
7. **Invoice & collect** (finance) — *New invoice* (defaults to delivered, un-invoiced quantities), *Issue*
   (the invoice becomes immutable), *Record payment* with a partial amount; try the same bank reference again to
   see duplicate detection; issue a credit note.
8. **Procure** (purchasing) — *Purchasing → Purchase request*, record two supplier quotations, compare (best price
   highlighted), accept, create and issue a supplier PO, *Receive goods* partially (weighted average cost updates).
9. **Reports** — 15 reports with filters, CSV and PDF export; profit definitions are printed under each report.
10. **Audit** — *Activity log* shows every change, approval, status transition and financial posting.

Reset the demo at any time with `php artisan migrate:fresh --seed` (end-to-end tests also create records).

## Tests

```bash
cd backend  && ./vendor/bin/pest          # feature + unit tests against the medicore_test MySQL database
cd frontend && npm run typecheck && npm run lint && npm test
cd frontend && npm run test:e2e           # Playwright; needs both servers running and seeded data
```

The E2E suite uses the locally installed Google Chrome (`channel: "chrome"`); set `E2E_CHANNEL=` and run
`npx playwright install chromium` to use Playwright's bundled browser instead.

## Seeded demo data

Generated by `DemoTransactionSeeder` through the same services the API uses (so stock, totals, numbering and audit
entries are consistent): 20 customers (with contacts and addresses), 12 suppliers, 50 products, 10 services,
15 tenders, 30+ quotations across every status, 20+ customer POs, 15+ supplier POs with goods receipts,
20+ deliveries, 20 invoices, 25 payments, supplier invoices and payments, serialised equipment and batch stock,
notifications and the activity log — spread over January–December of the current year.

## Known deviations from the brief

* Developed and tested locally on **PHP 8.2.12 and MariaDB 10.4** (XAMPP). The code targets PHP 8.3 / MySQL 8.4
  and uses no MariaDB-specific SQL; production should use PHP 8.3+ and MySQL 8.4.
* No Docker configuration is included (none was available in the build environment); see `docs/deployment`.
* PDF generation uses dompdf (pure PHP), so complex CSS is limited to what dompdf supports.
* E-mail delivery is configured with the `log` mailer; notifications are in-app only.

## Documentation

* [Architecture](docs/architecture/overview.md)
* [Database & ERD](docs/database/erd.md)
* [API overview](docs/api/README.md) and [OpenAPI spec](docs/api/openapi.yaml)
* [Workflows](docs/workflows/README.md) and [profit definitions](docs/workflows/profitability.md)
* [Deployment](docs/deployment/README.md)
