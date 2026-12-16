# How WS One connects to the firm's systems

WS One owns no client figures. Each area reads the product that holds them, as the
client, and shows which product every figure came from. Until a product is connected
an area shows demonstration figures, labelled on every screen. A connected product that
fails shows the failure and nothing invented.

This file is the contract. Each feature's own detail is in `docs/integration/`.

## Switching a product on

A product is live when both its variables are set (`src/server/connectors/http.ts`):

| Product | Address | Credential | How the credential is obtained |
|---|---|---|---|
| WS Insights | `INSIGHTS_API_URL` | `INSIGHTS_API_TOKEN` | An MCP OAuth token for WS One (`src/lib/mcp-auth.ts` there accepts it on finance-pack routes with page permissions) |
| TeamPay | `TEAMPAY_API_URL` | `TEAMPAY_API_TOKEN` | A service JWT, or token exchange per person (TeamPay has no refresh tokens today) |
| Autonomous AP | `AUTOAP_API_URL` | `AUTOAP_API_TOKEN` | An OAuth 2.1 client on its own server, operator audience (bills, approvals, reports only) |
| Signal | `SIGNAL_API_URL` | `SIGNAL_API_KEY` | A client API key of kind `api` with `ledger.read`, per client tenant |
| WSOP | `WSOP_API_URL` | `WSOP_API_TOKEN` | A service token; staff sign-on uses `WSOP_SSO_KEYS` separately |

Each group's identity in each product is in `src/server/orgs.ts` (`refs`): TeamPay employer
ids, Autonomous AP organisation id, Signal tenant and entity, WS Insights client and
organisations, WSOP client id. For a real client these come from WSOP's client record.

## The core areas

| Area | Product | Reads | Sends |
|---|---|---|---|
| Performance | WS Insights | `POST /api/finance-pack/kpis` (`kpiMetrics`, `bySite`), `/weekly`, `/site` | nothing |
| Payroll | TeamPay | `GET /payrolls/list?employer_id=` (`payroll_id`, `pay_period_name`, dates, `employee_count`, totals as decimal pounds, `approval_request_id`), `GET /tronc/sites/{id}/distributions` | `POST /payslips/approval_requests/{id}/approve` or `/reject` |
| Bills | Autonomous AP | `GET /api/v1/invoices?organisation_id=` (`InvoiceOutSchema`) | `GET /api/v1/approvals/my-tasks`, then `POST /api/v1/approvals/tasks/{id}/decision` |
| Books and close | Signal | `GET /api/lock?entity=`, `GET /api/bank?entity=` (minor units) | nothing yet: close steps, debtors and queries map from `/api/close` and `/api/workpapers` next |
| Tax | Signal | `GET /api/tax?entity=` (the nine boxes) | Signing is done in Signal itself until token exchange carries the person's authenticator |

Mapping functions are pure and tested (`tests/connectors.test.ts`) against payloads shaped
as each product's own types declare them. Money from TeamPay and Autonomous AP arrives as
decimal pounds and is converted to pence by string arithmetic (`toPence`), never by
multiplying a float; Signal sends minor units already.

## Rules WS One keeps

- It reads as the client and never wider: the operator audience in Autonomous AP, the
  client's own key in Signal, page permissions in WS Insights.
- Every decision is checked on WS One's server (role, authenticator, still waiting), then sent
  to the product, then written to WS One's append-only record. If the product refuses, nothing
  is recorded as done.
- It never writes to another product's database. Its own database is `WS_ONE_DATABASE_URL`;
  the shared `DATABASE_URL` other tooling sets is ignored on purpose.
- core's `/notifications` takes a `user_id` it does not check against the caller. WS One does
  not pass it through until core checks it.

## Changes needed in other products

Each product sets its own rules for change (WS Insights: pull requests of 100 lines or fewer
and no database changes; Autonomous AP and Signal: migrations ship with their code through
their own pipelines). These are listed in `TODO.md`, section 5, for each product's owner.
