# Budgets, new sites, your engagement and messages: how they connect

Each area shows demonstration figures until its product's address and credential are
set. A product that is set but fails shows the failure and nothing invented. Money is
integer pence; products that send pounds are converted by `toPence` (string arithmetic,
no floats).

## Budgets and forecasts (`/budgets`)

- Source: WS Insights, with the client's MCP OAuth token (`INSIGHTS_API_URL`, `INSIGHTS_API_TOKEN`).
- `POST /api/finance-pack/outturn` with `{filter:{client, organization, sites, year}}`.
  Each line: `header`, `ytd_amount`, `rest_of_year_amount`, `outturn_amount`, `budget_amount`
  (pounds). Mapped by `mapOutturn` (`src/server/connectors/forecasting.ts`), which refuses a
  line whose year to date plus rest of year is not its outturn.
- `GET /api/forecasting`: versions and scenarios (`liveForecastVersions`), for the versions table.
- WS One never works out an outturn of its own once Insights is connected. The demonstration
  engine (`src/server/features/budgets-data.ts`) treats a month as actual once the books are
  locked (31 Oct 2026) and changes only forecast months between cases.
- Still to map: monthly figures and by-site outturn from Insights (`/api/finance-pack/monthly`,
  `/site`), and scenarios from `/api/forecasting`. Until then a live view shows the outturn table only.

## New sites (`/projects`)

- Source: Signal (`SIGNAL_API_URL`, `SIGNAL_API_KEY`, `ledger.read`).
- `GET /api/projects?code=<code>&entity=<entity>`. Expected shape (`SignalProject`): the approved
  budget's lines (`category`, `kind: capital | preopening`, `amount`), actuals by category and kind,
  and commitments (auto-ap purchase orders carrying the project, empty until they reach Signal).
  Mapped by `mapProject`; spent never shows above committed.
- Pre-opening costs are kept apart from capital (FRS 102 section 17), as Signal's `lineKind` does.
- Milestones, variations and the risk note are the project team's and stay in WS One until WSOP or
  Signal holds them. A variation is decision kind `variation` (finance director or owner, with the
  authenticator where required); approved, it moves budget from the contingency to its line.
- Needed in Signal: the field names above confirmed against `api/projects.js`, and the project code
  for each group in its refs.

## Your engagement and the service score (`/engagement`)

- Source: WSOP, with `WSOP_API_URL` and `WSOP_API_TOKEN`. This is separate from `WSOP_SSO_KEYS`,
  which only verifies staff sign-on.
- Proposed contract (WSOP adds it under `/api/wsone`, scoped to the client the token is for):
  - `GET /api/wsone/clients/{id}/engagement`: services in rate card shape (`code`, `name`,
    `service_line`, `recurs: once | monthly | annual`, `list_price` in pounds or null when the firm has
    not decided one, `includes`) and the letter (`id`, `title`, `effective_from`, `sign_by`, `status`, `changes`).
  - `GET /api/wsone/clients/{id}/invoices`: `number`, `issued`, `due`, `net`, `vat`, `total`, `status`.
    An invoice whose net plus VAT is not its total is refused.
  - `POST /api/wsone/clients/{id}/esignatures/{letterId}`: sign, as the person.
  - `POST /api/wsone/clients/{id}/surveys`: `{pack, score, comment, email}`.
- Signing is decision kind `engagement` (the owner, `people.manage`). Ratings are events of kind
  `rating`, key `pack:YYYY-MM`; a score of 3 or less emails the client director the same day.

## Messages (`/requests`)

- Source: WSOP, same credential. `GET /api/wsone/clients/{id}/messages` (threads: `id`, `subject`,
  `resolved`, messages with `from_name`, `from_side: ws | client`, `sent_at`, `body`) and
  `POST` the same path for a reply (`threadId`) or a new thread (`subject`).
- What people write in WS One is an event (`thread` or `message`, key the thread id) in the
  append-only log, so it is on the record whether or not WSOP is connected, and is sent on to WSOP
  when it is. A thread is waiting on the client when the firm wrote last.
- A client's message emails the client director through Resend when `RESEND_API_KEY` is set.
  Staff with WSOP write access can reply from WS One as the firm; read-only staff cannot.
