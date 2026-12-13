# API overview

* Base path: `/api/v1` (through the Next.js proxy: `http://localhost:3000/api/v1`).
* Full endpoint list with permissions: [`openapi.yaml`](openapi.yaml) (128 operations, generated from Laravel's
  route table). Regenerate after route changes with the script described at the end of this page.
* JSON everywhere; dates `YYYY-MM-DD`; money and quantities are decimal **strings** (e.g. `"1939330.00"`).

## Authentication

```http
GET  /sanctum/csrf-cookie                  → sets XSRF-TOKEN cookie
POST /api/v1/auth/login  {email, password} → 200 {data: user}; header X-XSRF-TOKEN: <cookie value>
GET  /api/v1/auth/me                       → current user with role and permissions
POST /api/v1/auth/logout
```

Requests from another origin must send `Referer`/`Origin` of a stateful domain (`SANCTUM_STATEFUL_DOMAINS`).

## Conventions

| Topic | Convention |
|---|---|
| Lists | `?page=&per_page=(≤100)&search=&sort=&direction=asc|desc` plus whitelisted filters per endpoint (e.g. `status`, `customer_id`, `date_from`, `date_to`). Response: `{data: [], links, meta}` |
| Records | `{data: {...}}`; IDs are ULIDs. Resources include an `actions` object telling the client which operations the current user may perform on that record in its current state |
| State changes | Explicit endpoints, e.g. `POST /quotations/{id}/approval/approve`, `POST /quotations/{id}/convert`, `POST /deliveries/{id}/dispatch`, `POST /invoices/{id}/issue`, `POST /purchasing/supplier-purchase-orders/{id}/receive` |
| Errors | `401` unauthenticated, `403` forbidden, `404` not found, `419` CSRF mismatch, `422` `{message, errors}` for validation and business rules (e.g. "Payment exceeds the outstanding balance"), `429` rate limit. Server errors never expose stack traces when `APP_DEBUG=false` |
| Files | PDFs: `GET …/pdf` (`?download=1` for attachment disposition). Attachments: `POST /attachments/{type}/{id}` (multipart, ≤10 MB, pdf/images/office/csv/txt), `GET /attachments/{id}/download` |
| Lookups | `GET /lookups/{type}?q=` for selects (customers, suppliers, products, services, tenders, contacts, salespeople, tax-rates, locations, categories, roles); `GET /lookups/enums` |
| Reports | `GET /reports` (catalogue + access), `GET /reports/{key}`, `/reports/{key}/csv`, `/reports/{key}/pdf` with `from, to, customer_id, supplier_id, salesperson_id, product_id, status, institution_type` |

## Example: record a customer payment

```http
POST /api/v1/payments
{
  "customer_id": "01m9…",
  "payment_date": "2026-12-11",
  "method": "bank_transfer",
  "amount": "500.00",
  "reference": "TT-778812",
  "allocations": [{ "invoice_id": "01m9…", "amount": "500.00" }]
}
```

The server checks the customer, that every invoice belongs to the customer and is issued, that each allocation is
≤ the invoice's outstanding balance and the total ≤ the payment amount, refuses a reused bank reference for the
same customer, then updates invoice statuses inside one transaction.

## Regenerating `openapi.yaml`

The spec is produced from `php artisan route:list --json` by a small PHP script that maps each route to a path,
method, tag, permission (`x-permission`) and the standard error responses. Request/response bodies are documented
on this page and in the Form Request classes (`backend/app/Http/Requests`), which are the source of truth for
validation.
