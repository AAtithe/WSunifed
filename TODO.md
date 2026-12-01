# WS One: the build list

Everything WS One is to do. A box is ticked only when the feature works on screen, is tested,
and has its integration seam in place.

Status key: [x] done and tested · [~] built and tested on demonstration data; the live connection is written and waits on the product (section 5) · [ ] not started

## 0. Foundations

- [x] Connector layer: one adapter per product (WS Insights, TeamPay, Autonomous AP, Signal, WSOP), timeouts, honest errors, never a silent fall back to demo figures (`src/server/connectors`, `tests/connectors.test.ts`, `tests/live.test.ts`)
- [x] Integration contract: `docs/integration.md`, with each feature's detail in `docs/integration/`
- [x] Store: memory in development, Postgres when `WS_ONE_DATABASE_URL` is set (never the shared `DATABASE_URL`, which other products use); `db/schema.sql`, additive; tested on a real Postgres 16 (`npm run test:db` with `TEST_DATABASE_URL`)
- [x] Audit trail: an append-only event log the database enforces (update and delete refused by trigger); shown on People and access
- [x] Authenticator (RFC 6238): enrol with QR code, recovery codes hashed, one use per step, secrets sealed with AES-256-GCM; approving and signing need it outside demonstration mode (`WS_ONE_REQUIRE_MFA`)
- [x] Group switcher: memberships per person, a role per group, staff see every group read-only
- [x] Second demonstration group (Northgate Inns, five pubs)
- [x] Decisions kept in the store, folded from the log
- [x] Site ids per product (`SiteSpec.refs`): a live read for a site without one says so instead of reading the wrong site

## 1. Only possible because the products are joined

- [~] 13-week cash forecast with what-if levers (`/cash`)
- [~] Ask WS One: tools over the person's own figures; Claude when `ANTHROPIC_API_KEY` is set, a built-in answerer otherwise (`/ask`, top-bar box)
- [~] Monday briefing: house email layout, preview, weekly job (`CRON_SECRET`), sealed single-use approval links for pay runs and tronc (`/briefing`, `/approve/[token]`)
- [~] Alerts: thresholds per group, the alert centre, acknowledgement, the bell (`/alerts`)
- [~] Peer benchmarks with consent; no single peer's figure ever leaves the server; fewer than eight peers withholds the comparison (`/benchmarks`)

## 2. Deeper in each area

- [~] Daily pulse (`/pulse`)
- [~] Menu and margin, each dish judged against its own course (`/menu`)
- [~] Year-end accounts and the CT600, approved by a director over a SHA-256 of the figures (`/year-end`)
- [~] Year-end document requests with upload (`/year-end`)
- [~] Bill intake: upload, forwarding address, supplier upload links (`/bills`)
- [~] Budgets and forecasts with three cases (`/budgets`)
- [~] Board pack: review, comment by section, approve (`/board-pack`)
- [~] New sites: capital against budget, pre-opening costs apart, milestones, variations approved from contingency (`/projects`)

## 3. The relationship with WS

- [~] Your engagement: scope, monthly cost, the letter to sign, WS invoices (`/engagement`)
- [~] Service score: one tap after each pack; a low score emails the client director
- [~] Messages that send: replies and new threads stored and emailed to the team (`/requests`)

## 4. Quality and release

- [x] Every screen visited as four people across both groups at 1400px, and as the owner at 390px: no errors, no horizontal scroll, no screen opened without the role
- [x] 129 tests across connectors, store (memory and Postgres), authenticator, every feature engine and access
- [x] `.env.example` and README cover every variable
- [x] Pushed to `claude/elegant-allen-lvjn5v`

## 5. Waiting on other systems (cannot be done from this repository)

Each is a small change owned by that product's team, under its own rules (WS Insights: pull requests of 100 lines or fewer, no database changes; Autonomous AP and Signal: migrations ship with their code through their own pipelines).

- [ ] WSOP: add `wsone` as a sign-on audience; the client record (people, roles, each group's product ids and each site's product ids) for WS One to read; messages, billing, engagement letters and surveys under the proposed `/api/wsone` paths (`docs/integration/budgets-sites-engagement-messages.md`)
- [ ] TeamPay: a service credential or token exchange; `approval_request_id` on the payroll list
- [ ] Autonomous AP: an OAuth client for WS One, operator audience; confirm the upload and upload-link routes for intake
- [ ] Signal: an API key of kind `api` with `ledger.read` per client; a balance per bank account on `/api/bank` (today only lines carry one; WS One reads each account's newest line meanwhile); director approval through token exchange that carries the authenticator
- [ ] WS Insights: an MCP OAuth token for WS One; confirm DishIQ's dish and discount field names (`docs/integration/pulse-menu-benchmarks.md`)
- [ ] core: notifications per user (its `user_id` is not checked against the caller today, so WS One does not pass it through)
- [ ] Benchmarks: a consent clause in the engagement letter before any client's figures join the peer set
- [ ] Uploads above 4 MB: direct upload to storage (signed), since Vercel takes request bodies up to about 4.5 MB
- [ ] Email sending domain for the briefing and notifications (Resend) and its DNS records
- [ ] Production: a Postgres database for WS One (`WS_ONE_DATABASE_URL`), `npm run db:migrate`, `WS_ONE_SECRET`, `CRON_SECRET`, and `WS_ONE_DEMO=false` for real clients
