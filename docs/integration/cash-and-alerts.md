# Cash forecast and alerts: what they read from each product

Both run on demonstration figures until a product is connected (its address and credential
set, see `src/server/portal/products.ts`). The engines are pure (`src/server/features/cash-engine.ts`,
`alerts-engine.ts`); only the inputs change when a product goes live. Money is integer pence;
products that send decimal pounds are converted by `toPence` (string arithmetic, no floats).

## Cash forecast

| Input | Product | Endpoint | Fields mapped | Status |
|---|---|---|---|---|
| Opening balance | Signal | `GET /api/bank?entity=` | none yet, see below | Waiting on Signal |
| Supplier bills in hand, by week | Autonomous AP | `GET /api/v1/insights/organisations/{org}/cash-outlook?weeks=13&as_of=2026-11-30` | `weeks[].week_start`, `weeks[].bills`, `bill_count`, `overdue`, `overdue_count`, `undated`, `undated_count` | Mapped, `mapCashOutlook` in `src/server/connectors/cashflow.ts` |
| Suppliers yet to bill, by week | Autonomous AP | same | `weeks[].total` (bills plus `expected`), netted against bills in hand by the engine so nothing counts twice | Mapped |
| Takings forecast | WS Insights | `POST /api/finance-pack/weekly` (trend and budget) | the 12-week trend and budget run rate, through the portal's performance area | Through the shared Insights connector |
| Weekly and salaried pay | TeamPay | `GET /payrolls/list` | `effective_date`, `total_amount` (net), `pay_period_name` | Through the shared TeamPay connector |
| Tronc collected and paid | TeamPay | `GET /tronc/sites/{siteId}/distributions` | `totalPot`, `periodLabel`, `status` | Through the shared TeamPay connector |
| VAT, PAYE, pension, corporation tax | Signal | `GET /api/tax?entity=` (VAT); PAYE and pension from `lib/paye.js` liabilities | due date and amount | VAT mapped; PAYE and pension due dates are Signal's own (the 22nd, and the 22nd of the month after pay) |
| Debtor receipts | Signal | `GET /api/invoices` (aged debtors) | balance and overdue by customer | Demonstration until mapped |
| Rent and loan repayments | Signal | leases (`lib/leases`), recurring documents | due date and amount | Demonstration until mapped |

What the forecast assumes, shown on the page under "What this rests on":

- Takings follow the budget's run rate, scaled by the last four weeks against budget, with a seasonal shape for Christmas and January (`SEASON`).
- 90% of takings carry VAT at 20%; 86% are paid by card and settle two days later.
- Running costs (utilities, card fees, cleaning, marketing) are 24% of sales ex VAT, paid weekly.
- Suppliers bill at the cost of sales ratio (from GP%) plus VAT on part, falling due four weeks after purchase.

The "what if" levers (`?sales=`, `?delay=`, `?extra=`, `?week=`) are worked again on the server and never saved.

Signal note: `/api/cash` is the cash-ups review (till counts against takings), not a cash position. The bank
balances are on `/api/bank`, which returns `accounts` and `connections` but no balance on either; a balance
is on each bank line (`lines[].balance`, only with `?account=`). The shared Signal connector's `mapBooks`
reads `connections[].balance`, which Signal does not send. Either Signal adds the latest balance per account
to `accounts`, or WS One reads the newest line of each account. That choice is Signal's.

## Alerts

Thresholds are the group's setting `alerts.thresholds` in the WS One store, written with
`store().setSetting`, so every change is an event in the record with who made it.

| Alert | Reads | Product |
|---|---|---|
| Labour above the limit, GP below the floor, sales behind budget, by site | last week's site figures | WS Insights (`POST /api/finance-pack/kpis`, `bySite`) |
| Cash below the floor | the cash forecast's low week | joined |
| Supplier price rise above the limit | the bill's flags (`Price up N%`) | Autonomous AP (anomalies and price bands, `insights` domain) |
| Supplier bank details changed | the bill's flags, and `bank_matches_supplier = false` | Autonomous AP |
| Bank feed stopped or needs renewing | `connections[].status`, `consent_expires`, `provider` | Signal `GET /api/bank`, `mapFeeds`, following `lib/feedschedule.js` `health()`: expired, or a linked GoCardless consent ending within 14 days |
| Filing or payment due soon | deadlines not filed or paid within the window | Signal |

Acknowledging writes an `alert.ack` event keyed by the alert's id, carrying its fingerprint (the figure it
was raised on). The alert stays quiet for the whole group until the fingerprint changes. A site manager sees
their sites' alerts only: never group cash, bank feeds or tax dates.
