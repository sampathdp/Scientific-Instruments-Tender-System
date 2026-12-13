# Revenue, cost and profit definitions

These definitions are implemented in `backend/app/Services/ReportService.php` and `DashboardService.php` and are
printed under each financial report.

| Term | Definition |
|---|---|
| Invoiced | Invoices with status `issued`, `partially_paid`, `paid` or `overdue`. Drafts and cancelled invoices are excluded everywhere. |
| Gross sales | Σ quantity × unit price of invoiced lines (before discounts, excluding tax). |
| Discounts | Line discount plus the document discount, which is applied to each line after its line discount and stored on the line (`discount_amount`). |
| Net sales | Gross sales − discounts (excluding tax). Business profitability additionally deducts credit notes (net of tax). |
| Tax | VAT charged on invoices. Tax is a liability collected for the government — **never revenue**. |
| Invoiced total | Net sales + tax (what the customer owes). |
| Collected | Payments allocated to invoices, by payment date. |
| Product cost (COGS) | Σ quantity × unit cost of invoiced product lines, where unit cost is the weighted-average cost at which the goods were issued from stock (falls back to the product's purchase price only if nothing was ever received). |
| Service direct cost | Σ quantity × configured cost of invoiced service lines (e.g. installation labour). |
| Gross profit | Net sales − product cost − service direct cost. |
| Gross margin % | Gross profit ÷ net sales × 100 (blank when net sales is zero). |
| Outstanding | Invoiced total − allocated payments − credit notes, per invoice. |
| Ageing buckets | Days past due date as at the report's "to" date: current, 1–30, 31–60, 61–90, 90+. |
| Win rate | Quotations: approved ÷ (approved + rejected), by quotation date in the period. Tenders: awarded ÷ decided (awarded + lost). |

Operating expenses (salaries, rent, etc.) are not recorded by this system, so "profit" always means **gross profit**.
