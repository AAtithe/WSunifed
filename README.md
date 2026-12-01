# WS One

One sign-in and one home for every Williams, Stanley & Co client product. A client signs
in once and sees what needs them across payroll, supplier bills, the weekly flash, the
books and close, tax, the year end and their team at WS, then acts on it there.

It does not replace the products. WS Insights, TeamPay, Autonomous AP, Signal and WSOP stay
the systems of record; WS One reads each one as the client, shows where every figure came
from, and sends decisions back to the product that owns them. Until a product is connected
its areas show demonstration figures for two groups (Harbour & Vine Group, four restaurants;
Northgate Inns, five pubs), labelled on every screen.

`TODO.md` is the build list with the status of every item, including what waits on the other
products. `docs/integration.md` is the contract with each product.

## What a client gets

| Area | Route | From |
|---|---|---|
| Today: what needs you across every product, the close, deadlines, your team | `/` | all |
| Ask WS One: questions answered from your own figures, with links | `/ask` | all |
| Performance, the weekly flash | `/performance` | WS Insights |
| Daily pulse: yesterday by site, covers, weather, reviews, mystery diner | `/pulse` | WS Insights Daily Dish |
| 13-week cash forecast with what-if levers | `/cash` | Signal, Autonomous AP, TeamPay, WS Insights |
| Payroll and tronc, approved in place | `/payroll` | TeamPay |
| Bills: approve, hold, upload, forwarding address, supplier links | `/bills` | Autonomous AP |
| Menu and margin: dish engineering by course, discounts and voids | `/menu` | WS Insights DishIQ |
| Books and close, cash, the accountant's questions | `/books` | Signal |
| Tax and deadlines, the VAT return signed in place | `/tax` | Signal |
| Budgets and forecasts with three cases | `/budgets` | WS Insights |
| New sites: capital, pre-opening, milestones, variations | `/projects` | Signal |
| Board pack: review, comment, approve | `/board-pack` | WS Insights |
| Year end: accounts and CT600 approved by a director, document requests | `/year-end` | Signal |
| Peer benchmarks, with consent | `/benchmarks` | WS's client base, anonymised |
| Alerts on thresholds the group sets | `/alerts` | all |
| The Monday briefing email, and approving from it | `/briefing`, `/approve/[token]` | all |
| Documents, Messages, Your engagement and service score | `/documents`, `/requests`, `/engagement` | WSOP |
| People and access with the record of activity; Security with the authenticator | `/settings`, `/security` | WS One |

## How it is built

- `src/server/connectors/`: one adapter per product. Pure mapping functions, tested against
  payloads shaped as each product declares them. Pounds become pence by string arithmetic.
  A product that fails shows its failure and nothing invented.
- `src/server/portal/`: the client data boundary. Every screen reads through `getPortal`,
  trimmed to the person: a site manager sees their sites only, and a role without a capability
  gets nothing back.
- `src/server/features/`: each area is a feature registered in `registry.ts` (its nav entry,
  Needs you items, badge, search entries and the decisions it accepts).
- `src/app/(one)/actions.ts`: every decision is checked here on the server (role, the
  authenticator, the item still waiting), sent to the product when it is live, then written
  to the append-only record.
- `src/server/store/`: memory in development; Postgres (`db/schema.sql`) in production.
  Events are append only, enforced by a database trigger.
- `src/server/orgs.ts`: each group and site, with its id in every product.

## Sign-in and access

- Clients: an emailed link, single use, 20 minutes, signed in by POST so a mail scanner cannot
  spend it. Sessions last 12 hours.
- Staff: WSOP sign-on (Ed25519 statements, audience `wsone`), firm addresses only, read only.
- Roles per group: owner, finance director, general manager (site-scoped), payroll manager,
  board (read only). One person can hold a different role in each group and switch.
- Authenticator codes (RFC 6238) for anyone who approves or signs; required outside
  demonstration mode.

## The look

The house style is synced unedited from `AAtithe/house-style` (`npm run house:sync`) and
fingerprinted; logos come from its `brand/`. WS One's rules are `src/app/one.css`, colours as
tokens. Charts are inline SVG in Signal's validated series colours. Every screen is checked
at 1400px and 390px.

## Run it

```bash
npm install
npm run dev            # http://localhost:3000; the demo people are on the sign-in page
npm test               # 129 tests
npm run lint && npm run build
```

With a local Postgres:

```bash
WS_ONE_DATABASE_URL=postgres://... npm run db:migrate
TEST_DATABASE_URL=postgres://... npm run test:db
```

Production needs `WS_ONE_SECRET`, `WS_ONE_DATABASE_URL`, `CRON_SECRET` and `WS_ONE_DEMO=false`.
WS One deliberately ignores `DATABASE_URL`, which other products' tooling sets, so it can never
write into a database it does not own. Every variable is in `.env.example`. It deploys to
Vercel in London (`lhr1`), with the Monday briefing as a Vercel cron.
