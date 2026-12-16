# Year end, bill intake and board pack: how they connect

Each area reads demonstration figures until its product's address and credential are set
(`SIGNAL_API_URL` and `SIGNAL_API_KEY`, `AUTOAP_API_URL` and `AUTOAP_API_TOKEN`,
`INSIGHTS_API_URL` and `INSIGHTS_API_TOKEN`). A live product that fails is shown as failed,
with nothing invented in its place.

## Year end (Signal)

Connector: `src/server/connectors/statutory.ts`. Data: `src/server/features/yearend-data.ts`.

| WS One needs | Signal | Notes |
|---|---|---|
| Accounts, comparatives, checks, CT600 | `GET /api/statutory?entity=` (`lib/statutory.js` `build()`) | Minor units. Mapped by `mapLive`; line names come from Signal's keys until a label map is agreed. |
| Document requests | `GET /api/workpapers?entity=&view=requests` (W1, `lib/requests.js`) | `requested`, `received`, `accepted`. Only the firm accepts. |
| A director's approval | `POST /api/statutory?action=client_approve` | Signal requires the authenticator for this. WS One records the approval with the SHA-256 of the figures it was given against (event `decision`, key `accounts:<id>` or `ct600:<id>`, note `figures:<hash>`), and does not send it until token exchange carries the second factor. `sendDirectorApproval` is written and waiting. |
| A document for a request | Signal's `ledgers.fileDocument` with the request's `attach` | Not yet sent. Files are kept in WS One (`files`, purpose `yearend`, ref the request key) with their SHA-256, so the same bytes arriving later are recognised. |

The fingerprint here is over WS One's own reading of the figures; once live, use the
fingerprint Signal returns with `signatures[].figures` so the two agree exactly.

## Bill intake (Autonomous AP)

Connector: `src/server/connectors/collection.ts`. Feature: `src/server/features/intake.ts`.

| WS One needs | Autonomous AP | Notes |
|---|---|---|
| Send an uploaded bill | `POST /api/v1/organisations/{org}/collection/documents` (multipart, `file`, `source=ws-one`) | Goes into `IntakeWorkflow` like an emailed bill. The bill then arrives through `GET /api/v1/invoices`. |
| Supplier upload links | `GET /api/v1/organisations/{org}/collection/upload-links` | Demonstration links are signed by WS One and do not open anything. |
| The forwarding address | Autonomous AP's mailbox sources (`/collection/sources`) | `bills+{orgId}@in.williamsstanley.co` is a demonstration address until the mailbox is set up. |

Every file is checked by its bytes (PDF, JPEG, PNG, WebP, HEIC for bills; spreadsheets
too for the year end), limited to 15 MB, and refused if the same SHA-256 is already held.

Hosting limit: Vercel functions accept request bodies up to about 4.5 MB. Files above that
need a direct upload to storage (Vercel Blob or the product) with WS One recording the
result. Until then, larger files fail at the platform, not in WS One's checks.

## Board pack (WS Insights)

Connector: `src/server/connectors/boardpack.ts`. Data: `src/server/features/boardpack-data.ts`.

| WS One needs | WS Insights | Notes |
|---|---|---|
| The latest pack | `GET /api/board-pack?client=` over `core_board_pack` | Sections from `snapshot.sections`. Figures stay Insights' own. |
| Approval | `POST /api/board-pack/{id}/approve` | Insights' approval flow emails approvers today; WS One records the approval (event `decision`, key `boardpack:<id>`) and `sendBoardPackApproval` is written and waiting. Insights' rules apply: changes there are pull requests of 100 lines or fewer and no database changes. |
| Comments | WS One's own events (`comment`, key `boardpack:<id>:<section>`) | Insights has report comments (`core_report_comment`); mapping them is a later step. |
