# Daily pulse, Menu and margin, Benchmarks: how they go live

All three read WS Insights. Each runs on demonstration figures until `INSIGHTS_API_URL` and
`INSIGHTS_API_TOKEN` are set, and then reads through `productFetch("insights", ...)` with
an MCP OAuth bearer token, which Insights' report routes already accept
(`authorizeFinancePackRequest` in `src/lib/mcp-auth.ts`). A live read that fails shows the
failure on the page and no figures, never demonstration ones.

## Daily pulse

Connector: `src/server/connectors/dailydish.ts`.

| Call | Body | Fields WS One maps |
|---|---|---|
| `POST /api/daily-dish/daily-sales-report/BG` | `{filter:{client, organization, sites:[site], from, to}}` | `date`, `temp`, `sales`, `budget`, `covers`, `asph` |
| `POST /api/daily-dish/daily-sales-report/LW` | same | `date`, `sales` (last week) |
| `POST /api/daily-dish/daily-sales-report/LY` | same | `date`, `sales` (last year) |

The three are joined by date; the Total row is dropped; pounds become pence by string
arithmetic (`toPence`). Still to map, so shown as "not yet read" when live:

- Google reviews: Insights `/daily-dish/google-reviews` (fed by core's DataForSEO workflow).
- Mystery diner scores: Insights `/daily-dish/hgem-visit-score`.
- Weather condition (the report carries temperature; the weekly recap carries weather).
- Each WS One site needs its Insights site id (`SiteSpec` refs, from WSOP's client record).

## Menu and margin

Connector: `src/server/connectors/dishiq.ts`.

| Call | Query | Fields WS One maps |
|---|---|---|
| `GET /api/dishiq/dishes` | `siteIds`, `from`, `to`, `client` | `dish_id`, `name`, `category`, `price`, `cost`, `quantity` |
| `GET /api/dishiq/discounts` | same | `site_id`, `reason`, `type` (`discount` or `void`), `count`, `amount` |

The field names are WS One's expectation of DishIQ's dish and discount lists and must be
checked against `src/app/api/dishiq/*` before going live. WS One does the menu engineering
itself (`engineer` in `menu-data.ts`), so the quadrants are worked the same way live and in
the demonstration: margin on the price before VAT, popularity against 70% of an even share,
margin against the menu's weighted average.

## Benchmarks

No product holds benchmarks today; WS One builds them from each consenting client's weekly
figures, read exactly as that client's own Performance page reads them.

Before any real client's figures join the peer set:

1. The engagement letter carries a benchmarking consent clause (WSOP's proposal and
   engagement templates). The in-app consent records the owner's decision as an
   append-only event (`kind: consent`, `key: benchmarks`) and is the operative switch, but
   it must sit on the contractual clause, not replace it.
2. The peer set is built server-side from consenting groups only, of the same kind and 3 to
   6 sites, and is never sent to the browser: only `min`, quartiles, `median`, `max` and the
   group's own figure leave the server.
3. Fewer than eight peers withholds the comparison (`MIN_PEERS`).
4. Withdrawing consent takes the group out of every other group's set from the next read.
