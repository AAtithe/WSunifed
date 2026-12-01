# WS One: the build list

Everything WS One is to do, in the order it is being built. A box is ticked only when
the feature works on screen, is tested, and has its integration seam in place (a
connector that reads the real product once its address and credential are set).

Status key: [x] done and tested · [~] built on demonstration data, live connection waiting on the product · [ ] not started

## 0. Foundations

- [ ] Connector layer: one adapter per product (WS Insights, TeamPay, Autonomous AP, Signal, WSOP, core), each with a demo source and a live source behind the same interface, timeouts, and an honest error when a live product fails (never a silent fall back to demo figures)
- [ ] Integration contract written down: `docs/integration.md`, every endpoint WS One will call, per product, with the fields it maps
- [ ] Store: one interface, held in memory in development and in Postgres when `WS_ONE_DATABASE_URL` is set (never the shared `DATABASE_URL`, which other products use) (`db/schema.sql`, additive only), tested against a real Postgres
- [ ] Audit trail: every sign-in, decision, signature, setting change and message, append only, shown on People and access
- [ ] Two-factor codes (TOTP) for every role that approves or signs; enrol, verify, recovery codes; decisions refused without a verified session where required
- [ ] Group switcher: one person in several groups (and staff serving several clients) switch without signing out
- [ ] Second demonstration group so the switcher, benchmarks and staff view have something real to show
- [ ] Decisions stored through the store, not in a module map, so they survive a restart

## 1. Only possible because the products are joined

- [ ] 13-week cash forecast: bank balances, takings forecast, bills due and expected, payroll, tronc, VAT, PAYE, pension, corporation tax, rent; the low week called out with its causes; what-if levers
- [ ] Ask WS One: a question box on every page, routed to the right product's figures with the person's own access, answering with figures and links; uses Claude when `ANTHROPIC_API_KEY` is set, a deterministic answerer otherwise
- [ ] Monday briefing: the email (house email layout), a preview page, the weekly job, approve-from-email links that are signed, single use and expire
- [ ] Alerts: thresholds the client sets (labour, GP, sales against budget, cash floor, supplier bank details changed, price rises, bank feed expired, deadline near), an alert centre, the bell in the top bar
- [ ] Peer benchmarks: the group against anonymised similar groups (labour, GP, prime cost, spend a head, sales per site), with the consent recorded

## 2. Deeper in each area

- [ ] Daily pulse: yesterday by site against budget and last year, covers, spend a head, weather, Google reviews, mystery diner scores
- [ ] Menu and margin: dish GP, mix, stars and dogs, discounts and voids by site
- [ ] Year-end accounts and the CT600: review the figures and sign as a director in WS One
- [ ] Year-end document requests: a checklist from the accountant with upload against each item
- [ ] Bill intake: upload a bill, the forwarding address, supplier upload links
- [ ] Budgets and forecasts: year budget against outturn, scenarios
- [ ] Board pack: review, comment and approve
- [ ] New site tracker: capital budget against spend, pre-opening costs, the opening date and milestones

## 3. The relationship with WS

- [ ] Your engagement: scope of services, what is included, the engagement letter to sign, WS invoices and their status
- [ ] Service score: a one-tap rating after each pack, with a comment, seen by the client director
- [ ] Messages that send: replies and new threads stored, the WS team notified (WSOP when connected)

## 4. Quality and release

- [ ] Every screen checked at 1400px and 390px, no horizontal scroll, no console errors
- [ ] Tests: connectors, store (memory and Postgres), MFA, cash engine, alerts engine, benchmarks, briefing links, access on every new screen
- [ ] README and `.env.example` cover every new variable
- [ ] Push to `claude/elegant-allen-lvjn5v`

## 5. Waiting on other systems (cannot be done from this repository)

These change other products, each of which has its own rules (WS Insights: pull requests of 100 lines or fewer, no database changes; Autonomous AP and Signal: migrations ship with their code and only through their own pipelines). Each is a small change owned by that product's team.

- [ ] WSOP: add `wsone` as a sign-on audience; a client record and messages read for WS One
- [ ] TeamPay: a service credential (or token exchange) for WS One to read pay runs and send approvals as the client
- [ ] Autonomous AP: an OAuth client for WS One on its existing OAuth 2.1 server; read bills, approvals, cash outlook; send decisions
- [ ] Signal: an API key of kind `api` with `ledger.read` per client; lock, close, bank, tax, statutory, workpaper requests
- [ ] Signal: a balance per bank account on `/api/bank` (today only lines carry one; WS One reads each account's newest line meanwhile). `/api/cash` is till cash-ups, not a cash position, so the forecast uses `/api/bank`
- [ ] WS Insights: an MCP OAuth token for WS One; weekly, KPIs, site, daily dish, DishIQ, budgets, forecasting, board pack
- [ ] core: notifications per user (its `user_id` is not checked against the caller today, so WS One must not pass it through until fixed)
- [ ] Benchmarks: a consent clause in the engagement letter before any client's figures join the peer set
- [ ] Uploads above 4 MB: direct upload to storage (Vercel Blob or S3, signed), since Vercel takes request bodies up to about 4.5 MB
- [ ] Email sending domain for the briefing (Resend or SendGrid) and its DNS records
