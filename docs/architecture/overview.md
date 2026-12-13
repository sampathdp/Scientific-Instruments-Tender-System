# Architecture

## Components

```mermaid
flowchart LR
  B[Browser] -- "HTTPS, same origin" --> N[Next.js 15 server<br/>App Router UI]
  N -- "rewrite /api/* and /sanctum/*" --> L[Laravel 12 API<br/>/api/v1]
  L --> DB[(MySQL 8.4)]
  L --> FS[(Private storage<br/>attachments, images)]
  S[Scheduler: medicore:scan hourly] --> L
```

* **Single browser origin.** The UI is served by Next.js; `next.config.ts` rewrites `/api/*` and `/sanctum/*` to
  `BACKEND_URL` (a server-side variable, never bundled for the browser). Session cookies are therefore
  first-party, `SameSite=Lax`, `HttpOnly`, and CSRF is enforced with Laravel's `XSRF-TOKEN` cookie /
  `X-XSRF-TOKEN` header pair.
* **Authentication.** Laravel Sanctum SPA (cookie) authentication. Login is rate limited (5/min per e-mail+IP,
  20/min per IP), the session is regenerated on login, inactive users are refused and signed out by the `active`
  middleware, and passwords/tokens are never written to logs or the activity log.
* **Authorisation.** 36 permission strings grouped by module and assigned to 6 roles (editable). Every
  protected route carries `can:<permission>` middleware; record-level rules (e.g. only draft quotations can be
  edited; uploading or deleting an attachment requires the manage permission of the parent record’s module) live in policies and services. The UI receives the
  user's permissions from `/auth/me` and each resource's `actions` flags only to decide what to *show*.

## Backend layout (`backend/app`)

| Folder | Responsibility |
|---|---|
| `Http/Controllers/Api/V1` | Thin controllers: validate (Form Requests), authorise, call a service, return a Resource |
| `Http/Requests` | Validation rules; sales line rules shared by quotations and POs (`SalesLineRules`), purchasing rule sets (`PurchasingRules`) |
| `Http/Resources` | JSON shape, including per-record `actions` flags computed from status + permissions |
| `Services` | All business logic, each state-changing method wrapped in a database transaction: `QuotationService`, `TenderService`, `PurchaseOrderService`, `PurchasingService`, `InventoryService`, `DeliveryService`, `InvoiceService`, `PaymentService`, `ReportService`, `DashboardService`, `NotificationScanner`, `DocumentNumberService`, `PdfService`, `ActivityLogger` |
| `Enums` | Status enums with explicit allowed transitions (`canTransitionTo`) |
| `Support` | `Money` (bcmath, 2-dp half-up), `LineCalculator` (line and document totals), `ListQuery` (search/filter/sort/paginate whitelist), `Clock` (Asia/Colombo business date) |
| `Models` | Eloquent models with ULID primary keys and a morph map (no class names stored) |

### Financial integrity

* Totals are **never accepted from the client**. `LineCalculator` recomputes every line (quantity × price −
  discount, + tax at the rate snapshotted on the line) and the document totals with bcmath on save; feature tests
  post deliberately wrong totals to prove they are ignored.
* Issued invoices are immutable; corrections are made with credit notes (≤ outstanding balance).
* Payments: amount > 0, allocations ≤ each invoice's outstanding and ≤ the payment amount, one allocation per
  invoice, the bank reference must be unique per customer, and an identical payment within a few minutes needs
  explicit confirmation. Unallocated amounts remain as customer credit on the payment.
* Stock: each movement locks the `stock_levels` row (`SELECT … FOR UPDATE`), negative stock is refused unless the
  company setting allows it, receipts update the weighted average cost, and issues are costed at that average —
  which is what the profitability reports use.
* Document numbers (`QUO-2026-0001`, `INV-2026-0001`, …) are allocated from `document_sequences` under a row lock
  inside the same transaction, restart per calendar year, and can only be raised, never lowered.

## Frontend layout (`frontend/src`)

| Folder | Responsibility |
|---|---|
| `app/(app)/…` | Authenticated pages (one folder per module), wrapped by `AuthProvider` + `AppShell` |
| `app/login` | Sign-in page |
| `lib/api.ts` | Typed axios client: CSRF bootstrap, 419 retry, 401 → `/login?next=`, user-safe error messages, blob download for PDFs/attachments |
| `lib/format.ts` | Display formatting only (LKR, quantities, dates without time-zone shift, Colombo timestamps) |
| `components/data` | `DataTable` (server-side pagination/sort/filter), status badges, page header, empty/error/loading states, `RequirePermission` |
| `components/forms` | `EntityForm` (RHF + Zod), `ActionDialog`, `LookupSelect` (server search), sales line editor (preview totals only) |
| `components/documents` | Line/total tables, PDF buttons, attachments card |
| `components/dashboard` | Recharts charts with tooltips and “view as table” fallbacks |

## Time zones

Timestamps are stored in UTC. Business dates (quotation date, due date, …) are `DATE` columns interpreted in
Asia/Colombo (`APP_DISPLAY_TIMEZONE`); "today", overdue checks, ageing and the year used for numbering come from
`Clock`. The UI shows date-only values exactly as stored and converts timestamps to Asia/Colombo.
