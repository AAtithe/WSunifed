# WS One

One sign-in and one home for every Williams, Stanley & Co client product. A client
signs in once and sees what needs them across payroll, supplier bills, the weekly
flash, the books and close, tax deadlines, documents and their team, then acts on it
there: approve a pay run, approve bills, sign the VAT return, answer the accountant.

It does not replace the products. WS Insights, TeamPay, Autonomous AP and Signal stay
the systems of record; WS One reads each one as the client and shows where every
figure came from.

## What it unifies

| Area | Product | Reached through (from each product's own code) |
|---|---|---|
| Performance | WS Insights | `POST /api/finance-pack/{weekly,kpis,site}`, MCP OAuth bearer |
| Payroll and tronc | TeamPay | `GET /payrolls/list`, `/payrolls/{id}`, `/payslips/approvals/...`, `/tronc/sites/{id}/distributions`, bearer JWT |
| Bills | Autonomous AP | `GET /api/v1/invoices`, `/api/v1/approvals/my-tasks`, `POST /approvals/tasks/{id}/decision` |
| Books, close, cash, VAT | Signal | `GET /api/lock`, `/api/close`, `/api/bank`, `/api/tax`, API key with `ledger.read` |
| Staff sign-in, documents | WSOP | Ed25519 sign-on statements, as the deal room |

`src/server/portal/types.ts` is the shape every product maps into. `src/server/portal/index.ts`
is the client data boundary: everything a screen shows is read there and trimmed to the
person (a site manager sees their site only; a role without a capability gets nothing back,
not a hidden section). Money is integer pence, as in the deal room.

Until a product's address and credential are set it shows demonstration figures for
Harbour & Vine Group, and every screen says so.

## Sign-in

- Clients: an emailed link (the deal room's pattern). Made only for people in the directory,
  the page answers the same either way, the link works once, lasts 20 minutes and signs in
  on POST so a mail scanner cannot spend it. Sessions last 12 hours in an HttpOnly cookie.
- Staff: WSOP sign-on, ported from the deal room with the audience `wsone`. Firm addresses
  only; the statement is single use and bound to a nonce.
- Roles: owner, finance director, general manager (site-scoped), payroll manager, board
  (read only), following Signal's access model. Every decision is checked again on the server.

## The look

The house style is synced from `AAtithe/house-style` (`npm run house:sync`), unedited and
fingerprinted; the logos come from its `brand/`. WS One's own rules are `src/app/one.css`,
all colours as tokens. Charts are inline SVG using Signal's four validated series colours.
Checked at 1400px and 390px.

## Run it

```bash
npm install
npm run dev            # http://localhost:3000, demo people on the sign-in page
npm test               # sign-on, tokens, the data boundary, the house style
npm run lint && npm run build
```

Production needs `WS_ONE_SECRET`; without it nothing can be signed and pages refuse to
render. See `.env.example`. Deploys to Vercel in London (`lhr1`), beside the other products.

## Not done yet

1. Live connectors. The registry and shapes are in place; each product needs a service
   credential or token exchange so WS One can read as the client. Decisions sent to a
   live product are refused with a message rather than faked.
2. Postgres for the directory, sessions and spent links. Today they live in the instance,
   which is correct on one server and not across several.
3. TOTP for roles that approve or sign, as Signal requires.
4. WSOP needs `wsone` added as an audience for staff sign-in.
5. Messages reply through WSOP; the reply box is shown but not yet wired.
